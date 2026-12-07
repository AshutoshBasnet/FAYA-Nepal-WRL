import argon2 from 'argon2';

const ARGON2_OPTIONS: argon2.HashOptions = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
};

/**
 * Hash a plaintext password using Argon2id with strong security parameters.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  if (typeof plainPassword !== 'string' || plainPassword.length === 0) {
    throw new Error('Password must be a non-empty string.');
  }

  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

/**
 * Verify a plaintext password against a stored Argon2 hash.
 * Malformed, empty, or invalid hashes fail safely by returning false.
 */
export async function verifyPassword(
  passwordHash: string,
  plainPassword: string
): Promise<boolean> {
  if (
    typeof passwordHash !== 'string' ||
    passwordHash.length === 0 ||
    typeof plainPassword !== 'string' ||
    plainPassword.length === 0
  ) {
    return false;
  }

  try {
    return await argon2.verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}
