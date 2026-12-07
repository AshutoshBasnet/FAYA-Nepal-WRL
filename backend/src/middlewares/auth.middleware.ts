import { NextFunction, Request, Response } from 'express';
import { ApiResponse, UserRole } from '../types/api.types';
import { JwtVerificationError, verifyAccessToken } from '../utils/jwt.util';

function sendAuthError(
  res: Response,
  statusCode: 401 | 403,
  code: string,
  message: string
): void {
  const response: ApiResponse<null> = {
    success: false,
    data: null,
    error: {
      code,
      message,
    },
  };

  res.status(statusCode).json(response);
}

/**
 * Express middleware that validates a Bearer JWT access token from the Authorization
 * header and attaches the decoded JwtUserPayload to `req.user`.
 */
export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || typeof authHeader !== 'string') {
    sendAuthError(
      res,
      401,
      'UNAUTHORIZED',
      'Authorization header with Bearer token is required.'
    );
    return;
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    sendAuthError(
      res,
      401,
      'INVALID_AUTH_HEADER',
      'Authorization header must follow the format: Bearer <token>.'
    );
    return;
  }

  try {
    const payload = verifyAccessToken(parts[1]);
    req.user = payload;
    next();
  } catch (error) {
    if (error instanceof JwtVerificationError) {
      sendAuthError(res, 401, error.code, error.message);
      return;
    }

    next(error);
  }
}

export const requireAuth = authenticate;

/**
 * Role-Based Access Control (RBAC) middleware factory.
 * Ensures the authenticated `req.user` holds one of the allowed FAYA Nepal CMS roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendAuthError(
        res,
        401,
        'UNAUTHORIZED',
        'Authentication is required to access this resource.'
      );
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      sendAuthError(
        res,
        403,
        'FORBIDDEN',
        'You do not have permission to perform this action.'
      );
      return;
    }

    next();
  };
}
