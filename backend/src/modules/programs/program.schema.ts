import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const optionalUrlSchema = z
  .union([
    z.string().trim().url('Must be a valid URL (e.g. https://...).'),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  });

const optionalSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Slug must be at least 2 characters long.')
  .max(220, 'Slug must not exceed 220 characters.')
  .regex(
    slugRegex,
    'Slug may only contain lowercase letters, numbers, and single hyphens.'
  )
  .optional();

/**
 * Zod schema for POST /api/v1/programs
 */
export const createProgramSchema = z
  .object({
    title: z
      .string({ error: 'Program title is required.' })
      .trim()
      .min(2, 'Program title must be at least 2 characters long.')
      .max(200, 'Program title must not exceed 200 characters.'),
    slug: optionalSlugSchema,
    summary: z
      .string()
      .trim()
      .max(500, 'Summary must not exceed 500 characters.')
      .nullable()
      .optional(),
    description: z
      .string({ error: 'Program description is required.' })
      .trim()
      .min(10, 'Program description must be at least 10 characters long.'),
    iconUrl: optionalUrlSchema,
    coverImageUrl: optionalUrlSchema,
    coverImage: optionalUrlSchema,
    displayOrder: z
      .number({ error: 'displayOrder must be a number.' })
      .int('displayOrder must be an integer.')
      .min(0, 'displayOrder must be a non-negative integer.')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .transform(({ coverImage, coverImageUrl, ...rest }) => ({
    ...rest,
    coverImageUrl: coverImageUrl !== undefined ? coverImageUrl : coverImage,
  }));

/**
 * Zod schema for PUT /api/v1/programs/:id
 */
export const updateProgramSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Program title must be at least 2 characters long.')
      .max(200, 'Program title must not exceed 200 characters.')
      .optional(),
    slug: optionalSlugSchema,
    summary: z
      .string()
      .trim()
      .max(500, 'Summary must not exceed 500 characters.')
      .nullable()
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, 'Program description must be at least 10 characters long.')
      .optional(),
    iconUrl: optionalUrlSchema,
    coverImageUrl: optionalUrlSchema,
    coverImage: optionalUrlSchema,
    displayOrder: z
      .number({ error: 'displayOrder must be a number.' })
      .int('displayOrder must be an integer.')
      .min(0, 'displayOrder must be a non-negative integer.')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .transform(({ coverImage, coverImageUrl, ...rest }) => {
    const resolvedCover =
      coverImageUrl !== undefined ? coverImageUrl : coverImage;
    return {
      ...rest,
      ...(resolvedCover !== undefined ? { coverImageUrl: resolvedCover } : {}),
    };
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    {
      message: 'At least one field must be provided to update the program.',
    }
  );

export type CreateProgramInput = z.infer<typeof createProgramSchema>;
export type UpdateProgramInput = z.infer<typeof updateProgramSchema>;
