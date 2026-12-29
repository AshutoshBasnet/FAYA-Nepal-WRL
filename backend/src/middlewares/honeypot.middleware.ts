import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../types/api.types';

/**
 * Express middleware that checks a hidden honeypot form field (default: `website`).
 * Legitimate users leave this field empty; automated bots that populate it are
 * rejected immediately with HTTP 400 (`BOT_DETECTED`) without touching the database.
 */
export function checkHoneypot(fieldName = 'website') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const body = req.body as Record<string, unknown> | undefined;
    const rawValue = body ? body[fieldName] : undefined;

    const isTriggered =
      (typeof rawValue === 'string' && rawValue.trim().length > 0) ||
      (rawValue !== undefined &&
        rawValue !== null &&
        typeof rawValue !== 'string');

    if (isTriggered) {
      const response: ApiResponse<null> = {
        success: false,
        data: null,
        error: {
          code: 'BOT_DETECTED',
          message: 'Submission rejected due to suspicious automated activity.',
        },
      };

      res.status(400).json(response);
      return;
    }

    next();
  };
}
