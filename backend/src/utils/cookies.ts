import { CookieOptions, Response } from 'express';

export const REFRESH_TOKEN_COOKIE_NAME = 'refreshToken';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function getBaseCookieOptions(): CookieOptions {
  const isProduction = process.env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: isProduction,
    path: '/api/v1/auth',
  };
}

/**
 * Store the JWT refresh token in a hardened HttpOnly, SameSite=Strict cookie.
 */
export function setRefreshTokenCookie(res: Response, token: string): void {
  res.cookie(REFRESH_TOKEN_COOKIE_NAME, token, {
    ...getBaseCookieOptions(),
    maxAge: SEVEN_DAYS_MS,
  });
}

/**
 * Clear the refresh token cookie during logout or invalidation.
 */
export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, getBaseCookieOptions());
}
