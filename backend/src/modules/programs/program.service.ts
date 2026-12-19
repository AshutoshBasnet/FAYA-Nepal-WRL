import { Prisma, Program } from '@prisma/client';
import prisma from '../../config/db';
import { AppError } from '../../utils/AppError';
import { isValidUuid, slugify } from '../../utils/slug.util';
import {
  getAllProgramsWithProjectCounts,
  getProgramImpactSummary,
  ProgramImpactSummary,
  ProgramWithProjectCount,
} from './program.analytics';
import { CreateProgramInput, UpdateProgramInput } from './program.schema';

function handleProgramPrismaError(error: unknown, idOrSlug?: string): never {
  if (error instanceof AppError) {
    throw error;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new AppError(
        'A program with this slug already exists.',
        409,
        'DUPLICATE_PROGRAM_SLUG',
        error.meta
      );
    }

    if (error.code === 'P2025') {
      throw new AppError(
        `Program '${idOrSlug ?? ''}' was not found.`,
        404,
        'PROGRAM_NOT_FOUND'
      );
    }

    if (error.code === 'P2003') {
      throw new AppError(
        'Cannot delete program while projects are still linked to it. Reassign or delete linked projects first.',
        409,
        'PROGRAM_HAS_PROJECTS'
      );
    }
  }

  throw error;
}

/**
 * Lists all programs with child project counts.
 */
export async function listPrograms(options?: {
  onlyActive?: boolean;
}): Promise<ProgramWithProjectCount[]> {
  return getAllProgramsWithProjectCounts(options);
}

/**
 * Fetches a single program by slug with nested projects, metrics, and safe aggregated summary.
 */
export async function getProgramBySlug(
  slug: string
): Promise<ProgramImpactSummary> {
  return getProgramImpactSummary(slug);
}

/**
 * Creates a new thematic program (auto-slugifies title when slug is omitted).
 */
export async function createProgram(input: CreateProgramInput): Promise<Program> {
  const resolvedSlug = input.slug || slugify(input.title);

  if (!resolvedSlug) {
    throw new AppError(
      'Unable to generate a valid slug from the provided title.',
      400,
      'INVALID_PROGRAM_SLUG'
    );
  }

  try {
    return await prisma.program.create({
      data: {
        title: input.title,
        slug: resolvedSlug,
        summary: input.summary ?? null,
        description: input.description,
        iconUrl: input.iconUrl ?? null,
        coverImageUrl: input.coverImageUrl ?? null,
        displayOrder: input.displayOrder ?? 0,
        isActive: input.isActive ?? true,
      },
    });
  } catch (error) {
    handleProgramPrismaError(error, resolvedSlug);
  }
}

/**
 * Updates an existing program by UUID.
 */
export async function updateProgram(
  id: string,
  input: UpdateProgramInput
): Promise<Program> {
  if (!isValidUuid(id)) {
    throw new AppError(`Program '${id}' was not found.`, 404, 'PROGRAM_NOT_FOUND');
  }

  const updateData: Prisma.ProgramUpdateInput = {};

  if (input.title !== undefined) updateData.title = input.title;
  if (input.slug !== undefined) updateData.slug = input.slug;
  if (input.summary !== undefined) updateData.summary = input.summary;
  if (input.description !== undefined) updateData.description = input.description;
  if (input.iconUrl !== undefined) updateData.iconUrl = input.iconUrl;
  if (input.coverImageUrl !== undefined) {
    updateData.coverImageUrl = input.coverImageUrl;
  }
  if (input.displayOrder !== undefined) {
    updateData.displayOrder = input.displayOrder;
  }
  if (input.isActive !== undefined) updateData.isActive = input.isActive;

  try {
    return await prisma.program.update({
      where: { id },
      data: updateData,
    });
  } catch (error) {
    handleProgramPrismaError(error, id);
  }
}

/**
 * Deletes a program by UUID (SUPER_ADMIN only).
 */
export async function deleteProgram(id: string): Promise<{ id: string }> {
  if (!isValidUuid(id)) {
    throw new AppError(`Program '${id}' was not found.`, 404, 'PROGRAM_NOT_FOUND');
  }

  try {
    await prisma.program.delete({
      where: { id },
    });
    return { id };
  } catch (error) {
    handleProgramPrismaError(error, id);
  }
}
