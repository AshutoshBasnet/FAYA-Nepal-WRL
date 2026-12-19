import { ImpactMetric, Prisma, Project, ProjectStatus } from '@prisma/client';
import prisma from '../../config/db';
import { AppError } from '../../utils/AppError';

export interface ImpactMetricInput {
  id?: string;
  metricTitle: string;
  targetValue: number | string;
  achievedValue?: number | string;
  unit: string;
}

export interface CreateProjectWithMetricsInput {
  programId: string;
  title: string;
  slug: string;
  summary?: string | null;
  description: string;
  donorName: string;
  budgetNPR?: number | string | null;
  targetDistrict: string;
  status?: ProjectStatus;
  coverImageUrl?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  metrics?: ImpactMetricInput[];
}

export interface UpdateProjectWithMetricsInput {
  programId?: string;
  title?: string;
  slug?: string;
  summary?: string | null;
  description?: string;
  donorName?: string;
  budgetNPR?: number | string | null;
  targetDistrict?: string;
  status?: ProjectStatus;
  coverImageUrl?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  metrics?: ImpactMetricInput[];
  /**
   * When true (default), replaces the project's metric set atomically:
   * - Existing metrics omitted from `metrics` are deleted.
   * - Metrics with a matching `id` are updated.
   * - Metrics without an `id` are created.
   * When false, upserts/creates provided metrics without deleting unspecified ones.
   */
  replaceMetrics?: boolean;
}

export interface ProjectWithMetrics extends Project {
  program: {
    id: string;
    title: string;
    slug: string;
  };
  impactMetrics: ImpactMetric[];
}

interface NormalizedMetricInput {
  id?: string;
  metricTitle: string;
  targetValue: Prisma.Decimal;
  achievedValue: Prisma.Decimal;
  unit: string;
}

function normalizeOptionalString(
  value: string | null | undefined
): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalDecimal(
  value: number | string | null | undefined,
  fieldName: string
): Prisma.Decimal | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || (typeof value === 'string' && value.trim() === '')) {
    return null;
  }

  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new AppError(
      `${fieldName} must be a valid non-negative number.`,
      400,
      'INVALID_NUMERIC_FIELD',
      { field: fieldName }
    );
  }

  return new Prisma.Decimal(numeric.toFixed(2));
}

function normalizeOptionalDate(
  value: Date | string | null | undefined,
  fieldName: string
): Date | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || (typeof value === 'string' && value.trim() === '')) {
    return null;
  }

  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(
      `${fieldName} must be a valid ISO date.`,
      400,
      'INVALID_DATE_FIELD',
      { field: fieldName }
    );
  }

  return parsed;
}

function validateDateRange(
  startDate: Date | null | undefined,
  endDate: Date | null | undefined
): void {
  if (startDate && endDate && endDate.getTime() < startDate.getTime()) {
    throw new AppError(
      'endDate cannot be earlier than startDate.',
      400,
      'INVALID_DATE_RANGE'
    );
  }
}

/**
 * Validates and normalizes nested ImpactMetric inputs.
 * Enforces `targetValue >= 1` to guarantee safe completion percentage math
 * and prevent divide-by-zero errors in analytics aggregations.
 */
export function validateImpactMetricsInput(
  metrics?: ImpactMetricInput[]
): NormalizedMetricInput[] {
  if (!metrics || metrics.length === 0) {
    return [];
  }

  return metrics.map((metric, index) => {
    const metricTitle = metric.metricTitle?.trim();
    const unit = metric.unit?.trim();

    if (!metricTitle) {
      throw new AppError(
        `metrics[${index}].metricTitle is required.`,
        400,
        'INVALID_METRIC_TITLE',
        { index }
      );
    }

    if (!unit) {
      throw new AppError(
        `metrics[${index}].unit is required.`,
        400,
        'INVALID_METRIC_UNIT',
        { index }
      );
    }

    const parsedTarget =
      typeof metric.targetValue === 'number'
        ? metric.targetValue
        : Number(metric.targetValue);

    if (!Number.isFinite(parsedTarget) || parsedTarget < 1) {
      throw new AppError(
        `metrics[${index}].targetValue must be a numeric value >= 1 to prevent divide-by-zero errors.`,
        400,
        'INVALID_METRIC_TARGET',
        { index, targetValue: metric.targetValue }
      );
    }

    const rawAchieved =
      metric.achievedValue === undefined ? 0 : metric.achievedValue;
    const parsedAchieved =
      typeof rawAchieved === 'number' ? rawAchieved : Number(rawAchieved);

    if (!Number.isFinite(parsedAchieved) || parsedAchieved < 0) {
      throw new AppError(
        `metrics[${index}].achievedValue must be a non-negative number.`,
        400,
        'INVALID_METRIC_ACHIEVED',
        { index, achievedValue: metric.achievedValue }
      );
    }

    const normalizedId = metric.id?.trim();

    return {
      ...(normalizedId ? { id: normalizedId } : {}),
      metricTitle,
      targetValue: new Prisma.Decimal(parsedTarget.toFixed(2)),
      achievedValue: new Prisma.Decimal(parsedAchieved.toFixed(2)),
      unit,
    };
  });
}

function handleTransactionError(error: unknown): never {
  if (error instanceof AppError) {
    throw error;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new AppError(
        'A project with this slug already exists.',
        409,
        'DUPLICATE_PROJECT_SLUG',
        error.meta
      );
    }

    if (error.code === 'P2003') {
      throw new AppError(
        'Referenced program does not exist.',
        400,
        'INVALID_PROGRAM_REFERENCE',
        error.meta
      );
    }

    if (error.code === 'P2025') {
      throw new AppError(
        'Target project or impact metric record was not found.',
        404,
        'PROJECT_NOT_FOUND'
      );
    }
  }

  throw error;
}

const projectWithMetricsInclude = {
  program: {
    select: {
      id: true,
      title: true,
      slug: true,
    },
  },
  impactMetrics: {
    orderBy: { createdAt: 'asc' as const },
  },
};

/**
 * Atomically creates a Project and its optional child ImpactMetric records
 * within a single PostgreSQL transaction.
 */
export async function createProjectWithMetrics(
  data: CreateProjectWithMetricsInput
): Promise<ProjectWithMetrics> {
  const normalizedMetrics = validateImpactMetricsInput(data.metrics);
  const budgetNPR = normalizeOptionalDecimal(data.budgetNPR, 'budgetNPR');
  const startDate = normalizeOptionalDate(data.startDate, 'startDate');
  const endDate = normalizeOptionalDate(data.endDate, 'endDate');
  validateDateRange(startDate, endDate);

  const summary = normalizeOptionalString(data.summary);
  const coverImageUrl = normalizeOptionalString(data.coverImageUrl);

  try {
    return await prisma.$transaction(async (tx) => {
      const program = await tx.program.findUnique({
        where: { id: data.programId },
        select: { id: true },
      });

      if (!program) {
        throw new AppError(
          `Program with id '${data.programId}' was not found.`,
          404,
          'PROGRAM_NOT_FOUND'
        );
      }

      const createdProject = await tx.project.create({
        data: {
          programId: data.programId,
          title: data.title.trim(),
          slug: data.slug.trim(),
          summary: summary ?? null,
          description: data.description.trim(),
          donorName: data.donorName.trim(),
          budgetNPR: budgetNPR ?? null,
          targetDistrict: data.targetDistrict.trim(),
          status: data.status ?? ProjectStatus.PLANNING,
          coverImageUrl: coverImageUrl ?? null,
          startDate: startDate ?? null,
          endDate: endDate ?? null,
          ...(normalizedMetrics.length > 0
            ? {
                impactMetrics: {
                  create: normalizedMetrics.map((metric) => ({
                    metricTitle: metric.metricTitle,
                    targetValue: metric.targetValue,
                    achievedValue: metric.achievedValue,
                    unit: metric.unit,
                  })),
                },
              }
            : {}),
        },
        include: projectWithMetricsInclude,
      });

      return createdProject;
    });
  } catch (error) {
    handleTransactionError(error);
  }
}

/**
 * Atomically updates a Project and upserts/replaces its nested ImpactMetric records
 * within a single PostgreSQL transaction.
 */
export async function updateProjectWithMetrics(
  projectId: string,
  data: UpdateProjectWithMetricsInput
): Promise<ProjectWithMetrics> {
  const shouldSyncMetrics = data.metrics !== undefined;
  const normalizedMetrics = shouldSyncMetrics
    ? validateImpactMetricsInput(data.metrics)
    : [];

  const budgetNPR = normalizeOptionalDecimal(data.budgetNPR, 'budgetNPR');
  const startDate = normalizeOptionalDate(data.startDate, 'startDate');
  const endDate = normalizeOptionalDate(data.endDate, 'endDate');
  const summary = normalizeOptionalString(data.summary);
  const coverImageUrl = normalizeOptionalString(data.coverImageUrl);
  const replaceMetrics = data.replaceMetrics ?? true;

  try {
    return await prisma.$transaction(async (tx) => {
      const existingProject = await tx.project.findUnique({
        where: { id: projectId },
        select: {
          id: true,
          startDate: true,
          endDate: true,
          impactMetrics: {
            select: { id: true },
          },
        },
      });

      if (!existingProject) {
        throw new AppError(
          `Project with id '${projectId}' was not found.`,
          404,
          'PROJECT_NOT_FOUND'
        );
      }

      const effectiveStartDate =
        startDate !== undefined ? startDate : existingProject.startDate;
      const effectiveEndDate =
        endDate !== undefined ? endDate : existingProject.endDate;
      validateDateRange(effectiveStartDate, effectiveEndDate);

      if (data.programId !== undefined) {
        const program = await tx.program.findUnique({
          where: { id: data.programId },
          select: { id: true },
        });

        if (!program) {
          throw new AppError(
            `Program with id '${data.programId}' was not found.`,
            404,
            'PROGRAM_NOT_FOUND'
          );
        }
      }

      const updateData: Prisma.ProjectUncheckedUpdateInput = {};

      if (data.programId !== undefined) updateData.programId = data.programId;
      if (data.title !== undefined) updateData.title = data.title.trim();
      if (data.slug !== undefined) updateData.slug = data.slug.trim();
      if (summary !== undefined) updateData.summary = summary;
      if (data.description !== undefined) {
        updateData.description = data.description.trim();
      }
      if (data.donorName !== undefined) {
        updateData.donorName = data.donorName.trim();
      }
      if (budgetNPR !== undefined) updateData.budgetNPR = budgetNPR;
      if (data.targetDistrict !== undefined) {
        updateData.targetDistrict = data.targetDistrict.trim();
      }
      if (data.status !== undefined) updateData.status = data.status;
      if (coverImageUrl !== undefined) updateData.coverImageUrl = coverImageUrl;
      if (startDate !== undefined) updateData.startDate = startDate;
      if (endDate !== undefined) updateData.endDate = endDate;

      if (Object.keys(updateData).length > 0) {
        await tx.project.update({
          where: { id: projectId },
          data: updateData,
        });
      }

      if (shouldSyncMetrics) {
        const existingMetricIds = new Set(
          existingProject.impactMetrics.map((m) => m.id)
        );
        const retainedMetricIds = new Set<string>();

        const metricsToUpdate: Array<NormalizedMetricInput & { id: string }> =
          [];
        const metricsToCreate: NormalizedMetricInput[] = [];

        for (const metric of normalizedMetrics) {
          if (metric.id) {
            if (!existingMetricIds.has(metric.id)) {
              throw new AppError(
                `ImpactMetric '${metric.id}' does not belong to project '${projectId}'.`,
                400,
                'INVALID_METRIC_ID',
                { metricId: metric.id, projectId }
              );
            }
            retainedMetricIds.add(metric.id);
            metricsToUpdate.push({ ...metric, id: metric.id });
          } else {
            metricsToCreate.push(metric);
          }
        }

        if (replaceMetrics) {
          const idsToDelete = [...existingMetricIds].filter(
            (id) => !retainedMetricIds.has(id)
          );

          if (idsToDelete.length > 0) {
            await tx.impactMetric.deleteMany({
              where: {
                id: { in: idsToDelete },
                projectId,
              },
            });
          }
        }

        for (const metric of metricsToUpdate) {
          await tx.impactMetric.update({
            where: { id: metric.id },
            data: {
              metricTitle: metric.metricTitle,
              targetValue: metric.targetValue,
              achievedValue: metric.achievedValue,
              unit: metric.unit,
            },
          });
        }

        if (metricsToCreate.length > 0) {
          await tx.impactMetric.createMany({
            data: metricsToCreate.map((metric) => ({
              projectId,
              metricTitle: metric.metricTitle,
              targetValue: metric.targetValue,
              achievedValue: metric.achievedValue,
              unit: metric.unit,
            })),
          });
        }
      }

      const updatedProject = await tx.project.findUniqueOrThrow({
        where: { id: projectId },
        include: projectWithMetricsInclude,
      });

      return updatedProject;
    });
  } catch (error) {
    handleTransactionError(error);
  }
}
