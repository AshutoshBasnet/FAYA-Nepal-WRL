import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ApiResponse } from '../../types/api.types';

export const userRoleEnum = z.enum([
  'SUPER_ADMIN',
  'PROGRAM_EDITOR',
  'HR_STAFF',
]);

/**
 * Zod schema for POST /api/v1/auth/login
 */
export const loginSchema = z.object({
  email: z
    .string({ error: 'Email is required.' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address.'),
  password: z
    .string({ error: 'Password is required.' })
    .min(1, 'Password is required.'),
});

/**
 * Zod schema for POST /api/v1/auth/users (admin staff provisioning)
 */
export const createUserSchema = z.object({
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
  password: z
    .string({ error: 'Password is required.' })
    .min(8, 'Password must be at least 8 characters long.')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
    .regex(
      /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/,
      'Password must contain at least one number or special character.'
    ),
  role: userRoleEnum.optional().default('PROGRAM_EDITOR'),
  isActive: z.boolean().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;

/**
 * Reusable Express middleware for validating `req.body` against a Zod schema.
 * Returns HTTP 400 with field-level validation details using ApiResponse<null>.
 */
export function validateRequest<T extends z.ZodType>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body ?? {});

    if (!result.success) {
      const fieldErrors: Record<string, string[]> = {};

      for (const issue of result.error.issues) {
        const field = issue.path.length > 0 ? issue.path.join('.') : '_root';
        if (!fieldErrors[field]) {
          fieldErrors[field] = [];
        }
        fieldErrors[field].push(issue.message);
      }

      const response: ApiResponse<null> = {
        success: false,
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request body validation failed.',
          details: fieldErrors,
        },
      };

      res.status(400).json(response);
      return;
    }

    req.body = result.data;
    next();
  };
}
