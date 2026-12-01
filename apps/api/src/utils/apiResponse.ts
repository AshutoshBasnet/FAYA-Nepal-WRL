import { Response } from 'express';

export interface ApiErrorPayload {
  code: string;
  message: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T | null;
  error: ApiErrorPayload | null;
}

/**
 * Send a standardized success response.
 */
export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200
): Response<ApiResponse<T>> {
  return res.status(statusCode).json({
    success: true,
    data,
    error: null,
  });
}

/**
 * Send a standardized error response.
 */
export function sendError(
  res: Response,
  code: string,
  message: string,
  statusCode = 500
): Response<ApiResponse<null>> {
  return res.status(statusCode).json({
    success: false,
    data: null,
    error: {
      code,
      message,
    },
  });
}
