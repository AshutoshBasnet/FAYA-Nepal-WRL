import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fiscalYearRegex = /^\d{4}\/(\d{2,4})$/;

export const publicationCategoryEnum = z.enum([
  'ANNUAL_REPORT',
  'FINANCIAL_AUDIT',
  'SOCIAL_AUDIT',
  'CASE_STUDY',
  'POLICY_BRIEF',
  'NEWSLETTER',
]);

const optionalSlugSchema = z
  .union([
    z
      .string()
      .trim()
      .toLowerCase()
      .min(2, 'Slug must be at least 2 characters long.')
      .max(255, 'Slug must not exceed 255 characters.')
      .regex(
        slugRegex,
        'Slug may only contain lowercase letters, numbers, and single hyphens.'
      ),
    z.literal(''),
  ])
  .optional()
  .transform((val) => (val === '' ? undefined : val));

const optionalFileUrlSchema = z
  .union([
    z.string().trim().url('fileUrl must be a valid URL (e.g. https://...).'),
    z.literal(''),
  ])
  .optional()
  .transform((val) => (val === '' ? undefined : val));

/**
 * Zod schema for POST /api/v1/publications
 * Supports both multipart/form-data (with uploaded PDF) and metadata-only JSON with fileUrl.
 */
export const createPublicationSchema = z.object({
  title: z
    .string({ error: 'Publication title is required.' })
    .trim()
    .min(2, 'Publication title must be at least 2 characters long.')
    .max(255, 'Publication title must not exceed 255 characters.'),
  slug: optionalSlugSchema,
  description: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  category: publicationCategoryEnum,
  fiscalYear: z
    .string({ error: 'Fiscal year is required.' })
    .trim()
    .max(20, 'Fiscal year must not exceed 20 characters.')
    .regex(
      fiscalYearRegex,
      'Fiscal year must follow Nepali/English format (e.g. 2081/082 or 2025/2026).'
    ),
  fileUrl: optionalFileUrlSchema,
  fileSizeBytes: z.coerce
    .number()
    .int('fileSizeBytes must be an integer.')
    .min(0, 'fileSizeBytes must be non-negative.')
    .optional(),
});

/**
 * Zod schema for GET /api/v1/publications query filters & pagination.
 */
export const listPublicationsQuerySchema = z.object({
  category: publicationCategoryEnum.optional(),
  fiscalYear: z.string().trim().min(1).max(20).optional(),
  search: z.string().trim().min(1).max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type CreatePublicationInput = z.infer<typeof createPublicationSchema>;
export type ListPublicationsQuery = z.infer<typeof listPublicationsQuerySchema>;
