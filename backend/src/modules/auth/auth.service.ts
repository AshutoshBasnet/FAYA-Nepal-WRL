import { User } from '@prisma/client';
import prisma from '../../config/db';
import { JwtUserPayload, UserRole } from '../../types/api.types';
import { AppError } from '../../utils/AppError';
import {
  JwtVerificationError,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/jwt.util';
import { hashPassword, verifyPassword } from '../../utils/password.util';
import { CreateUserInput, LoginInput } from './auth.schema';

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}

/**
 * Strips sensitive fields (such as passwordHash) and maps database `name`
 * to API `fullName`.
 */
function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.name,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

function buildJwtPayload(user: User): Omit<JwtUserPayload, 'iat' | 'exp'> {
  return {
    sub: user.id,
    userId: user.id,
    email: user.email,
    role: user.role,
  };
}

/**
 * Authenticates a staff user by email and Argon2id password, returning
 * an access token, refresh token, and sanitized user profile.
 */
export async function login(input: LoginInput): Promise<LoginResult> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await verifyPassword(user.passwordHash, input.password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError(
      'Your account is deactivated. Please contact an administrator.',
      403,
      'ACCOUNT_DISABLED'
    );
  }

  const payload = buildJwtPayload(user);
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  return {
    accessToken,
    refreshToken,
    user: toPublicUser(user),
  };
}

/**
 * Validates an existing refresh token, verifies the user remains active in
 * PostgreSQL, and rotates both access and refresh tokens.
 */
export async function refreshSession(refreshToken: string): Promise<RefreshResult> {
  let decoded: JwtUserPayload;

  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error instanceof JwtVerificationError) {
      throw new AppError(
        'Refresh token is invalid or has expired.',
        401,
        'INVALID_REFRESH_TOKEN'
      );
    }
    throw error;
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
  });

  if (!user || !user.isActive) {
    throw new AppError(
      'User account no longer exists or is inactive.',
      401,
      'UNAUTHORIZED'
    );
  }

  const payload = buildJwtPayload(user);
  const accessToken = signAccessToken(payload);
  const newRefreshToken = signRefreshToken(payload);

  return {
    accessToken,
    refreshToken: newRefreshToken,
  };
}

/**
 * Retrieves the currently authenticated user's profile without passwordHash.
 */
export async function getAuthenticatedUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new AppError('Authenticated user not found.', 404, 'USER_NOT_FOUND');
  }

  if (!user.isActive) {
    throw new AppError(
      'Your account is deactivated. Please contact an administrator.',
      403,
      'ACCOUNT_DISABLED'
    );
  }

  return toPublicUser(user);
}

/**
 * Creates a new staff account (SUPER_ADMIN only) with Argon2id password hashing.
 */
export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existing) {
    throw new AppError(
      'A user with this email address already exists.',
      409,
      'EMAIL_ALREADY_EXISTS'
    );
  }

  const passwordHash = await hashPassword(input.password);

  const createdUser = await prisma.user.create({
    data: {
      name: input.fullName,
      email: input.email,
      passwordHash,
      role: input.role,
      isActive: input.isActive ?? true,
    },
  });

  return toPublicUser(createdUser);
}
