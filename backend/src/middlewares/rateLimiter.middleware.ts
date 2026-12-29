import { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ApiResponse } from '../types/api.types';

function sendRateLimitResponse(
  res: Response,
  message: string
): void {
  const response: ApiResponse<null> = {
    success: false,
    data: null,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message,
    },
  };

  res.status(429).json(response);
}

/**
 * Strict rate limiter for public submission endpoints (job applications, contact inquiries).
 * Allows a maximum of 5 requests per hour per IP address.
 */
export const publicFormLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, res: Response) => {
    sendRateLimitResponse(
      res,
      'Too many submissions from this IP address. Please try again after an hour.'
    );
  },
});

/**
 * Lenient baseline rate limiter for general public API routes.
 * Allows up to 100 requests per 15 minutes per IP address.
 */
export const apiGeneralLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, res: Response) => {
    sendRateLimitResponse(
      res,
      'Too many requests from this IP address. Please try again shortly.'
    );
  },
});
