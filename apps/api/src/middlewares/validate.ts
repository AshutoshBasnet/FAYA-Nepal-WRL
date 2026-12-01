import { NextFunction, Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { sendError } from '../utils/apiResponse';

/**
 * Reusable Zod request validation middleware.
 * Validates incoming request `body`, `query`, and `params` against a Zod schema
 * (typically `z.object({ body: ..., query: ..., params: ... })`).
 */
export function validateRequest(schema: z.ZodType) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const parsed = (await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      })) as {
        body?: unknown;
        query?: Request['query'];
        params?: Request['params'];
      };

      if (parsed.body !== undefined) {
        req.body = parsed.body;
      }
      if (parsed.query !== undefined) {
        req.query = parsed.query;
      }
      if (parsed.params !== undefined) {
        req.params = parsed.params;
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const message = error.issues
          .map((issue) =>
            issue.path.length > 0
              ? `${issue.path.join('.')}: ${issue.message}`
              : issue.message
          )
          .join('; ');

        sendError(res, 'VALIDATION_ERROR', message || 'Invalid request data', 400);
        return;
      }

      next(error);
    }
  };
}
