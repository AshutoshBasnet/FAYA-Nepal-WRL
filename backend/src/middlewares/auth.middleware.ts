import { NextFunction, Request, Response } from 'express';
import { ApiResponse, UserRole } from '../types/api.types';
import { verifyAccessToken } from '../utils/jwt';

function sendAuthError(
  res: Response,
  statusCode: number,
  code: string,
  message: string
): void {
  const response: ApiResponse<null> = {
    success: false,
    data: null,
    error: { code, message },
  };
  res.status(statusCode).json(response);
}

/**
 * Verifies the Bearer JWT access token from the Authorization header
 * and attaches the decoded payload to `req.user`.
 */
export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendAuthError(
      res,
      401,
      'UNAUTHORIZED',
      'Authentication required. Missing or malformed Bearer token.'
    );
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();

  if (!token) {
    sendAuthError(res, 401, 'UNAUTHORIZED', 'Authentication token is empty.');
    return;
  }

  try {
    const decoded = verifyAccessToken(token);
    req.user = decoded;
    next();
  } catch {
    sendAuthError(
      res,
      401,
      'INVALID_TOKEN',
      'Access token is invalid or has expired.'
    );
  }
}

/**
 * Restricts route access to users holding one of the permitted RBAC roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendAuthError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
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
