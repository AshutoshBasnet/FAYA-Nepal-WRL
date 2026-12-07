import { CookieOptions, Response } from 'express';

export const REFRESH_TOKEN_COOKIE_NAME = 'refreshToken';
export const REFRESH_TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getBaseRefreshCookieOptions(): CookieOptions {
  const configuredDomain = process.env.COOKIE_DOMAIN?.trim();

  // Host-only cookies work reliably across localhost ports (:3000 <-> :5000);
  // only attach an explicit Domain attribute for non-localhost deployments (e.g. .fayanepal.org).
  const domainOption =
    configuredDomain && configuredDomain !== 'localhost'
      ? { domain: configuredDomain }
      : {};

  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/v1/auth',
    ...domainOption,
  };
}

/**
 * Persist the rotated refresh token inside an HttpOnly, SameSite=Strict cookie
 * scoped to /api/v1/auth for 7 days.
 */
export function setRefreshTokenCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
    ...getBaseRefreshCookieOptions(),
    maxAge: REFRESH_TOKEN_MAX_AGE_MS,
  });
}

/**
 * Clear the refresh token cookie using matching security and path attributes.
 */
export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, getBaseRefreshCookieOptions());
}
