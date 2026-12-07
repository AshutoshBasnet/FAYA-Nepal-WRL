import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import { AppError } from '../../utils/AppError';
import {
  clearRefreshTokenCookie,
  REFRESH_TOKEN_COOKIE_NAME,
  setRefreshTokenCookie,
} from '../../utils/cookie.util';
import { CreateUserInput, LoginInput } from './auth.schema';
import * as authService from './auth.service';

/**
 * POST /api/v1/auth/login
 */
export async function loginHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as LoginInput;
    const { accessToken, refreshToken, user } = await authService.login(input);

    setRefreshTokenCookie(res, refreshToken);

    const response: ApiResponse<{
      accessToken: string;
      user: authService.PublicUser;
    }> = {
      success: true,
      data: { accessToken, user },
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/auth/refresh
 */
export async function refreshHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookieToken = req.cookies?.[REFRESH_TOKEN_COOKIE_NAME] as
      | string
      | undefined;
    const bodyToken =
      typeof req.body?.refreshToken === 'string'
        ? req.body.refreshToken
        : undefined;
    const refreshToken = cookieToken || bodyToken;

    if (!refreshToken) {
      throw new AppError(
        'Refresh token is missing.',
        401,
        'MISSING_REFRESH_TOKEN'
      );
    }

    const { accessToken, refreshToken: rotatedRefreshToken } =
      await authService.refreshSession(refreshToken);

    setRefreshTokenCookie(res, rotatedRefreshToken);

    const response: ApiResponse<{ accessToken: string }> = {
      success: true,
      data: { accessToken },
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 401) {
      clearRefreshTokenCookie(res);
    }
    next(error);
  }
}

/**
 * POST /api/v1/auth/logout
 */
export function logoutHandler(_req: Request, res: Response): void {
  clearRefreshTokenCookie(res);

  const response: ApiResponse<{ message: string }> = {
    success: true,
    data: { message: 'Logged out successfully.' },
    error: null,
  };

  res.status(200).json(response);
}

/**
 * GET /api/v1/auth/me
 */
export async function meHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const user = await authService.getAuthenticatedUser(req.user.userId);

    const response: ApiResponse<authService.PublicUser> = {
      success: true,
      data: user,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/auth/users (SUPER_ADMIN only)
 */
export async function createUserHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateUserInput;
    const user = await authService.createUser(input);

    const response: ApiResponse<{ user: authService.PublicUser }> = {
      success: true,
      data: { user },
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}
