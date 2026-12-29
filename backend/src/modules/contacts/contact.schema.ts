import { z } from 'zod';

/**
 * Zod schema for POST /api/v1/contacts
 */
export const createContactSchema = z.object({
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
    .string()
    .trim()
    .max(30, 'Phone number must not exceed 30 characters.')
    .optional(),
  subject: z
    .string({ error: 'Subject is required.' })
    .trim()
    .min(3, 'Subject must be at least 3 characters long.')
    .max(255, 'Subject must not exceed 255 characters.'),
  message: z
    .string({ error: 'Message is required.' })
    .trim()
    .min(10, 'Message must be at least 10 characters long.')
    .max(5000, 'Message must not exceed 5000 characters.'),
  website: z
    .string()
    .optional()
    .refine((value) => !value || value.trim().length === 0, {
      message: 'Spam detected.',
    }),
});

export type CreateContactInput = z.infer<typeof createContactSchema>;
