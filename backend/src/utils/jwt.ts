import jwt, { SignOptions } from 'jsonwebtoken';
import { JwtUserPayload } from '../types/api.types';

const DEV_ACCESS_FALLBACK = 'faya-nepal-dev-access-secret-change-in-production';
const DEV_REFRESH_FALLBACK = 'faya-nepal-dev-refresh-secret-change-in-production';

function getAccessSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_ACCESS_SECRET must be defined in production');
  }

  return DEV_ACCESS_FALLBACK;
}

function getRefreshSecret(): string {
  const secret = process.env.JWT_REFRESH_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_REFRESH_SECRET must be defined in production');
  }

  return DEV_REFRESH_FALLBACK;
}

const ACCESS_EXPIRES_IN = (process.env.JWT_ACCESS_EXPIRES_IN ||
  '15m') as SignOptions['expiresIn'];
const REFRESH_EXPIRES_IN = (process.env.JWT_REFRESH_EXPIRES_IN ||
  '7d') as SignOptions['expiresIn'];

/**
 * Sign a short-lived (15m) JWT access token.
 */
export function signAccessToken(payload: Omit<JwtUserPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, getAccessSecret(), {
    expiresIn: ACCESS_EXPIRES_IN,
  });
}

/**
 * Sign a long-lived (7d) JWT refresh token.
 */
export function signRefreshToken(payload: Omit<JwtUserPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, getRefreshSecret(), {
    expiresIn: REFRESH_EXPIRES_IN,
  });
}

/**
 * Verify and decode a JWT access token.
 */
export function verifyAccessToken(token: string): JwtUserPayload {
  return jwt.verify(token, getAccessSecret()) as JwtUserPayload;
}

/**
 * Verify and decode a JWT refresh token.
 */
export function verifyRefreshToken(token: string): JwtUserPayload {
  return jwt.verify(token, getRefreshSecret()) as JwtUserPayload;
}
