import jwt, {
  JsonWebTokenError,
  JwtPayload,
  NotBeforeError,
  SignOptions,
  TokenExpiredError,
} from 'jsonwebtoken';
import {
  JwtRefreshPayload,
  JwtUserPayload,
  UserRole,
} from '../types/api.types';

const DEFAULT_ACCESS_EXPIRES_IN = '15m';
const DEFAULT_REFRESH_EXPIRES_IN = '7d';

const VALID_ROLES: ReadonlySet<UserRole> = new Set([
  'SUPER_ADMIN',
  'PROGRAM_EDITOR',
  'HR_STAFF',
]);

export type JwtVerificationErrorCode =
  | 'MISSING_TOKEN'
  | 'TOKEN_EXPIRED'
  | 'INVALID_TOKEN'
  | 'TOKEN_TYPE_MISMATCH';

export class JwtVerificationError extends Error {
  public readonly code: JwtVerificationErrorCode;
  public readonly statusCode = 401;

  constructor(message: string, code: JwtVerificationErrorCode) {
    super(message);
    this.name = 'JwtVerificationError';
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

function getRequiredSecret(
  envVar: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET'
): string {
  const secret = process.env[envVar]?.trim();
  if (!secret) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
  return secret;
}

function buildSignClaims(payload: JwtUserPayload): JwtUserPayload {
  if (!payload.userId || !payload.email || !VALID_ROLES.has(payload.role)) {
    throw new Error('Invalid JWT user payload claims.');
  }

  return {
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
    sub: payload.sub ?? payload.userId,
  };
}

function parseVerifiedUserPayload(decoded: string | JwtPayload): JwtUserPayload {
  if (typeof decoded !== 'object' || decoded === null) {
    throw new JwtVerificationError('Malformed token payload.', 'INVALID_TOKEN');
  }

  const { userId, email, role, sub, iat, exp } = decoded as JwtPayload & {
    userId?: unknown;
    email?: unknown;
    role?: unknown;
  };

  if (
    typeof userId !== 'string' ||
    userId.length === 0 ||
    typeof email !== 'string' ||
    email.length === 0 ||
    typeof role !== 'string' ||
    !VALID_ROLES.has(role as UserRole)
  ) {
    throw new JwtVerificationError(
      'Token payload is missing required user claims.',
      'INVALID_TOKEN'
    );
  }

  return {
    userId,
    email,
    role: role as UserRole,
    ...(typeof sub === 'string' ? { sub } : {}),
    ...(typeof iat === 'number' ? { iat } : {}),
    ...(typeof exp === 'number' ? { exp } : {}),
  };
}

function mapJwtVerifyError(error: unknown, tokenLabel: string): JwtVerificationError {
  if (error instanceof JwtVerificationError) {
    return error;
  }
  if (error instanceof TokenExpiredError) {
    return new JwtVerificationError(`${tokenLabel} has expired.`, 'TOKEN_EXPIRED');
  }
  if (error instanceof JsonWebTokenError || error instanceof NotBeforeError) {
    return new JwtVerificationError(`${tokenLabel} is invalid.`, 'INVALID_TOKEN');
  }
  return new JwtVerificationError(`${tokenLabel} verification failed.`, 'INVALID_TOKEN');
}

/**
 * Sign a short-lived JWT access token (default 15m).
 */
export function signAccessToken(payload: JwtUserPayload): string {
  const secret = getRequiredSecret('JWT_ACCESS_SECRET');
  const expiresIn = (process.env.JWT_ACCESS_EXPIRES_IN?.trim() ||
    DEFAULT_ACCESS_EXPIRES_IN) as SignOptions['expiresIn'];

  return jwt.sign(buildSignClaims(payload), secret, { expiresIn });
}

/**
 * Sign a long-lived JWT refresh token (default 7d) tagged with tokenType: 'refresh'.
 */
export function signRefreshToken(payload: JwtUserPayload): string {
  const secret = getRequiredSecret('JWT_REFRESH_SECRET');
  const expiresIn = (process.env.JWT_REFRESH_EXPIRES_IN?.trim() ||
    DEFAULT_REFRESH_EXPIRES_IN) as SignOptions['expiresIn'];

  return jwt.sign(
    {
      ...buildSignClaims(payload),
      tokenType: 'refresh',
    },
    secret,
    { expiresIn }
  );
}

/**
 * Verify a JWT access token signature, expiration, and claims.
 */
export function verifyAccessToken(token: string): JwtUserPayload {
  if (typeof token !== 'string' || token.trim().length === 0) {
    throw new JwtVerificationError('Access token is missing.', 'MISSING_TOKEN');
  }

  const secret = getRequiredSecret('JWT_ACCESS_SECRET');

  try {
    const decoded = jwt.verify(token, secret);
    if (
      typeof decoded === 'object' &&
      decoded !== null &&
      (decoded as JwtPayload).tokenType === 'refresh'
    ) {
      throw new JwtVerificationError(
        'Refresh tokens cannot be used for API authorization.',
        'TOKEN_TYPE_MISMATCH'
      );
    }

    return parseVerifiedUserPayload(decoded);
  } catch (error) {
    throw mapJwtVerifyError(error, 'Access token');
  }
}

/**
 * Verify a JWT refresh token signature, expiration, and 'refresh' tokenType claim.
 */
export function verifyRefreshToken(token: string): JwtRefreshPayload {
  if (typeof token !== 'string' || token.trim().length === 0) {
    throw new JwtVerificationError('Refresh token is missing.', 'MISSING_TOKEN');
  }

  const secret = getRequiredSecret('JWT_REFRESH_SECRET');

  try {
    const decoded = jwt.verify(token, secret);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      (decoded as JwtPayload).tokenType !== 'refresh'
    ) {
      throw new JwtVerificationError(
        'Invalid refresh token type.',
        'TOKEN_TYPE_MISMATCH'
      );
    }

    const userPayload = parseVerifiedUserPayload(decoded);
    return {
      ...userPayload,
      tokenType: 'refresh',
    };
  } catch (error) {
    throw mapJwtVerifyError(error, 'Refresh token');
  }
}
