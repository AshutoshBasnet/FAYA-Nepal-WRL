import { NextFunction, Request, Response } from 'express';
import { sendError } from '../utils/apiResponse';

/**
 * Custom application error class for expected HTTP/domain errors
 * (e.g. validation failures, not found, unauthorized).
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_SERVER_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Centralized Express error-handling middleware.
 * Must be registered after all routes so forwarded errors (via next(err)) land here.
 */
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Handle known operational errors thrown via AppError
  if (err instanceof AppError) {
    sendError(res, err.code, err.message, err.statusCode);
    return;
  }

  // Log unexpected errors on the server without leaking stack traces to clients
  console.error('[Unhandled Error]', err);

  sendError(
    res,
    'INTERNAL_SERVER_ERROR',
    'An unexpected error occurred. Please try again later.',
    500
  );
}
