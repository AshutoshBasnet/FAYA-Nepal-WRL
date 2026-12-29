import { z } from 'zod';
import { slugify } from '../../utils/slug.util';

export const vacancyTypeEnum = z.enum([
  'Full-time',
  'Part-time',
  'Contract',
  'Tender',
]);

/**
 * Zod schema for POST /api/v1/vacancies
 */
export const createVacancySchema = z
  .object({
    title: z
      .string({ error: 'Title is required.' })
      .trim()
      .min(3, 'Title must be at least 3 characters long.')
      .max(255, 'Title must not exceed 255 characters.'),
    slug: z
      .string()
      .trim()
      .max(255, 'Slug must not exceed 255 characters.')
      .optional(),
    type: vacancyTypeEnum,
    location: z
      .string({ error: 'Location is required.' })
      .trim()
      .min(2, 'Location must be at least 2 characters long.')
      .max(150, 'Location must not exceed 150 characters.'),
    dutyStation: z
      .string({ error: 'Duty station is required.' })
      .trim()
      .min(2, 'Duty station must be at least 2 characters long.')
      .max(150, 'Duty station must not exceed 150 characters.'),
    description: z
      .string({ error: 'Description is required.' })
      .trim()
      .min(10, 'Description must be at least 10 characters long.'),
    requirements: z
      .string({ error: 'Requirements are required.' })
      .trim()
      .min(10, 'Requirements must be at least 10 characters long.'),
    deadline: z
      .string({ error: 'Deadline is required.' })
      .trim()
      .refine((value) => !Number.isNaN(Date.parse(value)), {
        message: 'Deadline must be a valid ISO date string.',
      })
      .refine((value) => new Date(value).getTime() > Date.now(), {
        message: 'Deadline must be a date in the future.',
      }),
    isActive: z.boolean().optional().default(true),
  })
  .transform((data) => ({
    ...data,
    slug: data.slug && data.slug.length > 0 ? slugify(data.slug) : slugify(data.title),
  }));

/**
 * Zod schema for POST /api/v1/vacancies/:id/apply
 */
export const createApplicationSchema = z.object({
  fullName: z
    .string({ error: 'Full name is required.' })
    .trim()
    .min(2, 'Full name must be at least 2 characters long.')
    .max(150, 'Full name must not exceed 150 characters.'),
  email: z
    .string({ error: 'Email is required.' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address.')
    .max(255, 'Email must not exceed 255 characters.'),
  phone: z
    .string({ error: 'Phone number is required.' })
    .trim()
    .min(7, 'Phone number must be at least 7 characters long.')
    .max(30, 'Phone number must not exceed 30 characters.'),
  coverLetter: z
    .string()
    .trim()
    .max(5000, 'Cover letter must not exceed 5000 characters.')
    .optional(),
  website: z
    .string()
    .optional()
    .refine((value) => !value || value.trim().length === 0, {
      message: 'Spam detected.',
    }),
});

export type CreateVacancyInput = z.infer<typeof createVacancySchema>;
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
