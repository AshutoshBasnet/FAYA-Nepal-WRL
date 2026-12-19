import { Prisma } from '@prisma/client';
import prisma from '../../config/db';
import {
  deleteFromCloudinary,
  uploadBufferToCloudinary,
} from '../../services/cloudinary.service';
import { ApiPaginationMeta } from '../../types/api.types';
import { AppError } from '../../utils/AppError';
import { isValidUuid, slugify } from '../../utils/slug.util';
import {
  CreatePublicationInput,
  ListPublicationsQuery,
} from './publication.schema';

const publicationWithAuthorSelect = {
  id: true,
  authorId: true,
  title: true,
  slug: true,
  description: true,
  category: true,
  fileUrl: true,
  fileSizeBytes: true,
  fiscalYear: true,
  downloadCount: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: {
      id: true,
      name: true,
    },
  },
} satisfies Prisma.PublicationSelect;

export type PublicationWithAuthor = Prisma.PublicationGetPayload<{
  select: typeof publicationWithAuthorSelect;
}>;

export interface PaginatedPublicationsResult {
  items: PublicationWithAuthor[];
  meta: ApiPaginationMeta;
}

/**
 * Lists publications with pagination and dynamic filters (`category`, `fiscalYear`, `search`).
 */
export async function listPublications(
  query: ListPublicationsQuery
): Promise<PaginatedPublicationsResult> {
  const where: Prisma.PublicationWhereInput = {};

  if (query.category) {
    where.category = query.category;
  }

  if (query.fiscalYear) {
    where.fiscalYear = query.fiscalYear;
  }

  if (query.search) {
    where.title = {
      contains: query.search,
      mode: 'insensitive',
    };
  }

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    prisma.publication.findMany({
      where,
      select: publicationWithAuthorSelect,
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: query.limit,
    }),
    prisma.publication.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
    },
  };
}

/**
 * Fetches a single publication by UUID with safe author projection (no passwordHash).
 */
export async function getPublicationById(
  id: string
): Promise<PublicationWithAuthor> {
  if (!isValidUuid(id)) {
    throw new AppError(
      `Publication '${id}' was not found.`,
      404,
      'PUBLICATION_NOT_FOUND'
    );
  }

  const publication = await prisma.publication.findUnique({
    where: { id },
    select: publicationWithAuthorSelect,
  });

  if (!publication) {
    throw new AppError(
      `Publication '${id}' was not found.`,
      404,
      'PUBLICATION_NOT_FOUND'
    );
  }

  return publication;
}

/**
 * Creates a publication record. When an uploaded PDF buffer is provided, streams
 * it directly to Cloudinary (`resourceType: 'raw'`) and rolls back the asset if
 * the database insert fails.
 */
export async function createPublication(
  input: CreatePublicationInput,
  authorId: string,
  file?: Express.Multer.File
): Promise<PublicationWithAuthor> {
  const resolvedSlug = input.slug || slugify(input.title);

  if (!resolvedSlug) {
    throw new AppError(
      'Unable to generate a valid slug from the provided title.',
      400,
      'INVALID_PUBLICATION_SLUG'
    );
  }

  if (!file && !input.fileUrl) {
    throw new AppError(
      'A PDF file upload (field "file") or a valid fileUrl is required.',
      400,
      'FILE_REQUIRED'
    );
  }

  let fileUrl = input.fileUrl ?? '';
  let fileSizeBytes = input.fileSizeBytes ?? 0;
  let uploadedPublicId: string | null = null;

  if (file) {
    const uploadResult = await uploadBufferToCloudinary(file.buffer, {
      folder: 'faya-nepal/publications',
      resourceType: 'raw',
    });

    fileUrl = uploadResult.secureUrl;
    fileSizeBytes = uploadResult.bytes || file.size;
    uploadedPublicId = uploadResult.publicId;
  }

  try {
    return await prisma.publication.create({
      data: {
        authorId,
        title: input.title,
        slug: resolvedSlug,
        description: input.description ?? null,
        category: input.category,
        fiscalYear: input.fiscalYear,
        fileUrl,
        fileSizeBytes,
      },
      select: publicationWithAuthorSelect,
    });
  } catch (error) {
    if (uploadedPublicId) {
      await deleteFromCloudinary(uploadedPublicId, 'raw').catch((cleanupErr) => {
        console.error(
          '[Publications] Failed to roll back Cloudinary upload:',
          cleanupErr
        );
      });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new AppError(
          'A publication with this slug already exists.',
          409,
          'DUPLICATE_PUBLICATION_SLUG',
          error.meta
        );
      }

      if (error.code === 'P2003') {
        throw new AppError(
          'Authenticated author record was not found.',
          400,
          'INVALID_AUTHOR_REFERENCE'
        );
      }
    }

    throw error;
  }
}

/**
 * Deletes a publication record by UUID (returns 404 if not found).
 */
export async function deletePublication(id: string): Promise<{ id: string }> {
  if (!isValidUuid(id)) {
    throw new AppError(
      `Publication '${id}' was not found.`,
      404,
      'PUBLICATION_NOT_FOUND'
    );
  }

  try {
    await prisma.publication.delete({
      where: { id },
    });
    return { id };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new AppError(
        `Publication '${id}' was not found.`,
        404,
        'PUBLICATION_NOT_FOUND'
      );
    }
    throw error;
  }
}
