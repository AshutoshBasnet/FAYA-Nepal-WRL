import { Prisma } from '@prisma/client';

export interface VacancyExpiryCheckable {
  isActive: boolean;
  deadline: Date | string;
}

/**
 * Reusable Prisma `where` scope for public vacancy listings and lookups.
 * Automatically excludes inactive openings and vacancies whose deadline has passed.
 */
export function activeVacancyWhere(
  now: Date = new Date()
): Prisma.VacancyWhereInput {
  return {
    isActive: true,
    deadline: {
      gte: now,
    },
  };
}

/**
 * Verifies whether a vacancy record is still open and accepting applications.
 * Guards against inactive flags, expired deadlines, and invalid date values.
 */
export function isVacancyOpen(
  vacancy: VacancyExpiryCheckable,
  now: Date = new Date()
): boolean {
  if (!vacancy || vacancy.isActive !== true) {
    return false;
  }

  const deadlineDate =
    vacancy.deadline instanceof Date
      ? vacancy.deadline
      : new Date(vacancy.deadline);

  const deadlineMs = deadlineDate.getTime();
  const nowMs = now.getTime();

  if (Number.isNaN(deadlineMs) || Number.isNaN(nowMs)) {
    return false;
  }

  return deadlineMs >= nowMs;
}
