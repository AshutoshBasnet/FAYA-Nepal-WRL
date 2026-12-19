import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import prisma from '../../config/db';
import { ApiResponse } from '../../types/api.types';
import { AppError } from '../../utils/AppError';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface DownloadIncrementResult {
  id: string;
  slug: string;
  fileUrl: string;
  downloadCount: number;
}

/**
 * Atomically increments a Publication's `downloadCount` in PostgreSQL
 * (`SET download_count = download_count + 1`) to eliminate lost updates
 * under concurrent download traffic.
 */
export async function incrementDownloadCount(
  publicationId: string
): Promise<DownloadIncrementResult> {
  const normalizedId = publicationId.trim();
  if (!normalizedId || !UUID_REGEX.test(normalizedId)) {
    throw new AppError(
      'Invalid publication identifier.',
      400,
      'INVALID_PUBLICATION_ID'
    );
  }

  try {
    return await prisma.publication.update({
      where: { id: normalizedId },
      data: {
        downloadCount: {
          increment: 1,
        },
      },
      select: {
        id: true,
        slug: true,
        fileUrl: true,
        downloadCount: true,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new AppError(
        `Publication with id '${normalizedId}' was not found.`,
        404,
        'PUBLICATION_NOT_FOUND'
      );
    }

    throw error;
  }
}

/**
 * Express route handler for `GET /api/v1/publications/:id/download`.
 * Looks up the publication, returns a standardized 404 ApiResponse if missing,
 * increments `downloadCount` atomically, and issues a 302 redirect straight
 * to the CDN `fileUrl` so Express never buffers large PDF payloads.
 */
export async function handlePublicationDownload(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params.id;
    const publicationId = typeof rawId === 'string' ? rawId.trim() : '';

    if (!publicationId || !UUID_REGEX.test(publicationId)) {
      const response: ApiResponse<null> = {
        success: false,
        data: null,
        error: {
          code: 'PUBLICATION_NOT_FOUND',
          message: 'Publication not found.',
        },
      };
      res.status(404).json(response);
      return;
    }

    const publication = await prisma.publication.findUnique({
      where: { id: publicationId },
      select: {
        id: true,
        fileUrl: true,
      },
    });

    if (!publication) {
      const response: ApiResponse<null> = {
        success: false,
        data: null,
        error: {
          code: 'PUBLICATION_NOT_FOUND',
          message: `Publication with id '${publicationId}' was not found.`,
        },
      };
      res.status(404).json(response);
      return;
    }

    await incrementDownloadCount(publication.id);

    res.redirect(302, publication.fileUrl);
  } catch (error) {
    next(error);
  }
}
