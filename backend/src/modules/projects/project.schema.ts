import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const projectStatusEnum = z.enum([
  'PLANNING',
  'ACTIVE',
  'COMPLETED',
  'ON_HOLD',
]);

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
  .max(255, 'Slug must not exceed 255 characters.')
  .regex(
    slugRegex,
    'Slug may only contain lowercase letters, numbers, and single hyphens.'
  )
  .optional();

const isoDateStringSchema = z
  .string({ error: 'Date must be a valid ISO date string.' })
  .trim()
  .min(1, 'Date cannot be empty.')
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Must be a valid ISO 8601 date string.',
  });

const optionalNullableDateSchema = z
  .union([isoDateStringSchema, z.literal(''), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  });

/**
 * Zod schema for creating an ImpactMetric (standalone or nested inside a project).
 */
export const createMetricSchema = z.object({
  id: z.string().uuid('Metric id must be a valid UUID.').optional(),
  metricTitle: z
    .string({ error: 'Metric title is required.' })
    .trim()
    .min(2, 'Metric title must be at least 2 characters long.')
    .max(200, 'Metric title must not exceed 200 characters.'),
  targetValue: z
    .number({ error: 'targetValue must be a number.' })
    .refine(Number.isFinite, 'targetValue must be a finite number.')
    .min(1, 'targetValue must be >= 1 to prevent divide-by-zero errors.'),
  achievedValue: z
    .number({ error: 'achievedValue must be a number.' })
    .refine(Number.isFinite, 'achievedValue must be a finite number.')
    .min(0, 'achievedValue must be a non-negative number.')
    .optional()
    .default(0),
  unit: z
    .string({ error: 'Unit is required.' })
    .trim()
    .min(1, 'Unit is required.')
    .max(60, 'Unit must not exceed 60 characters.'),
});

/**
 * Zod schema for PATCH /api/v1/projects/:projectId/metrics/:metricId
 */
export const updateMetricSchema = z
  .object({
    metricTitle: z
      .string()
      .trim()
      .min(2, 'Metric title must be at least 2 characters long.')
      .max(200, 'Metric title must not exceed 200 characters.')
      .optional(),
    targetValue: z
      .number({ error: 'targetValue must be a number.' })
      .refine(Number.isFinite, 'targetValue must be a finite number.')
      .min(1, 'targetValue must be >= 1 to prevent divide-by-zero errors.')
      .optional(),
    achievedValue: z
      .number({ error: 'achievedValue must be a number.' })
      .refine(Number.isFinite, 'achievedValue must be a finite number.')
      .min(0, 'achievedValue must be a non-negative number.')
      .optional(),
    unit: z
      .string()
      .trim()
      .min(1, 'Unit cannot be empty.')
      .max(60, 'Unit must not exceed 60 characters.')
      .optional(),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    {
      message: 'At least one metric field must be provided to update.',
    }
  );

/**
 * Zod schema for POST /api/v1/projects
 */
export const createProjectSchema = z
  .object({
    programId: z
      .string({ error: 'programId is required.' })
      .uuid('programId must be a valid UUID.'),
    title: z
      .string({ error: 'Project title is required.' })
      .trim()
      .min(2, 'Project title must be at least 2 characters long.')
      .max(255, 'Project title must not exceed 255 characters.'),
    slug: optionalSlugSchema,
    summary: z
      .string()
      .trim()
      .max(600, 'Summary must not exceed 600 characters.')
      .nullable()
      .optional(),
    description: z
      .string({ error: 'Project description is required.' })
      .trim()
      .min(10, 'Project description must be at least 10 characters long.'),
    donorName: z
      .string({ error: 'donorName is required.' })
      .trim()
      .min(2, 'donorName must be at least 2 characters long.')
      .max(200, 'donorName must not exceed 200 characters.'),
    budgetNPR: z
      .number({ error: 'budgetNPR must be a number.' })
      .refine(Number.isFinite, 'budgetNPR must be a finite number.')
      .min(0, 'budgetNPR must be a non-negative number.')
      .nullable()
      .optional(),
    targetDistrict: z
      .string({ error: 'targetDistrict is required.' })
      .trim()
      .min(2, 'targetDistrict must be at least 2 characters long.')
      .max(150, 'targetDistrict must not exceed 150 characters.'),
    status: projectStatusEnum.optional().default('PLANNING'),
    coverImageUrl: optionalUrlSchema,
    coverImage: optionalUrlSchema,
    startDate: isoDateStringSchema,
    endDate: optionalNullableDateSchema,
    metrics: z.array(createMetricSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate) {
      if (Date.parse(data.endDate) < Date.parse(data.startDate)) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'endDate cannot be earlier than startDate.',
        });
      }
    }
  })
  .transform(({ coverImage, coverImageUrl, ...rest }) => ({
    ...rest,
    coverImageUrl: coverImageUrl !== undefined ? coverImageUrl : coverImage,
  }));

/**
 * Zod schema for PUT /api/v1/projects/:id
 */
export const updateProjectSchema = z
  .object({
    programId: z.string().uuid('programId must be a valid UUID.').optional(),
    title: z
      .string()
      .trim()
      .min(2, 'Project title must be at least 2 characters long.')
      .max(255, 'Project title must not exceed 255 characters.')
      .optional(),
    slug: optionalSlugSchema,
    summary: z
      .string()
      .trim()
      .max(600, 'Summary must not exceed 600 characters.')
      .nullable()
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, 'Project description must be at least 10 characters long.')
      .optional(),
    donorName: z
      .string()
      .trim()
      .min(2, 'donorName must be at least 2 characters long.')
      .max(200, 'donorName must not exceed 200 characters.')
      .optional(),
    budgetNPR: z
      .number({ error: 'budgetNPR must be a number.' })
      .refine(Number.isFinite, 'budgetNPR must be a finite number.')
      .min(0, 'budgetNPR must be a non-negative number.')
      .nullable()
      .optional(),
    targetDistrict: z
      .string()
      .trim()
      .min(2, 'targetDistrict must be at least 2 characters long.')
      .max(150, 'targetDistrict must not exceed 150 characters.')
      .optional(),
    status: projectStatusEnum.optional(),
    coverImageUrl: optionalUrlSchema,
    coverImage: optionalUrlSchema,
    startDate: optionalNullableDateSchema,
    endDate: optionalNullableDateSchema,
    metrics: z.array(createMetricSchema).optional(),
    replaceMetrics: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate) {
      if (Date.parse(data.endDate) < Date.parse(data.startDate)) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'endDate cannot be earlier than startDate.',
        });
      }
    }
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
      message: 'At least one field must be provided to update the project.',
    }
  );

/**
 * Zod schema for GET /api/v1/projects query filters
 */
export const projectFilterQuerySchema = z.object({
  district: z.string().trim().min(1).optional(),
  donor: z.string().trim().min(1).optional(),
  status: projectStatusEnum.optional(),
  programId: z.string().uuid('programId must be a valid UUID.').optional(),
});

export type CreateMetricInput = z.infer<typeof createMetricSchema>;
export type UpdateMetricInput = z.infer<typeof updateMetricSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ProjectFilterQuery = z.infer<typeof projectFilterQuerySchema>;
