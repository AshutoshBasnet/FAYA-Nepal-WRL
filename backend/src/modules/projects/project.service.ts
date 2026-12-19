import { ImpactMetric, Prisma } from '@prisma/client';
import prisma from '../../config/db';
import { AppError } from '../../utils/AppError';
import { isValidUuid, slugify } from '../../utils/slug.util';
import {
  CreateMetricInput,
  CreateProjectInput,
  ProjectFilterQuery,
  UpdateMetricInput,
  UpdateProjectInput,
} from './project.schema';
import {
  createProjectWithMetrics,
  ProjectWithMetrics,
  updateProjectWithMetrics,
} from './project.transaction';

const projectWithRelationsInclude = {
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
 * Lists projects with optional dynamic query filters (`district`, `donor`, `status`, `programId`).
 */
export async function listProjects(
  filters: ProjectFilterQuery
): Promise<ProjectWithMetrics[]> {
  const where: Prisma.ProjectWhereInput = {};

  if (filters.status) {
    where.status = filters.status;
  }

  if (filters.programId) {
    where.programId = filters.programId;
  }

  if (filters.district) {
    where.targetDistrict = {
      contains: filters.district,
      mode: 'insensitive',
    };
  }

  if (filters.donor) {
    where.donorName = {
      contains: filters.donor,
      mode: 'insensitive',
    };
  }

  return prisma.project.findMany({
    where,
    include: projectWithRelationsInclude,
    orderBy: [{ status: 'asc' }, { startDate: 'desc' }, { createdAt: 'desc' }],
  });
}

/**
 * Fetches a single project by slug with its parent program and impact metrics.
 */
export async function getProjectBySlug(
  slug: string
): Promise<ProjectWithMetrics> {
  const normalizedSlug = slug.trim();
  if (!normalizedSlug) {
    throw new AppError('Project slug is required.', 400, 'INVALID_PROJECT_SLUG');
  }

  const project = await prisma.project.findUnique({
    where: { slug: normalizedSlug },
    include: projectWithRelationsInclude,
  });

  if (!project) {
    throw new AppError(
      `Project with slug '${normalizedSlug}' was not found.`,
      404,
      'PROJECT_NOT_FOUND'
    );
  }

  return project;
}

/**
 * Creates a project (and optional nested impact metrics) inside an atomic Prisma transaction.
 */
export async function createProject(
  input: CreateProjectInput
): Promise<ProjectWithMetrics> {
  const resolvedSlug = input.slug || slugify(input.title);

  if (!resolvedSlug) {
    throw new AppError(
      'Unable to generate a valid slug from the provided project title.',
      400,
      'INVALID_PROJECT_SLUG'
    );
  }

  return createProjectWithMetrics({
    ...input,
    slug: resolvedSlug,
  });
}

/**
 * Updates a project (and optionally syncs nested metrics) inside an atomic Prisma transaction.
 */
export async function updateProject(
  id: string,
  input: UpdateProjectInput
): Promise<ProjectWithMetrics> {
  if (!isValidUuid(id)) {
    throw new AppError(`Project '${id}' was not found.`, 404, 'PROJECT_NOT_FOUND');
  }

  return updateProjectWithMetrics(id, input);
}

/**
 * Deletes a project by UUID (cascades child impact metrics).
 */
export async function deleteProject(id: string): Promise<{ id: string }> {
  if (!isValidUuid(id)) {
    throw new AppError(`Project '${id}' was not found.`, 404, 'PROJECT_NOT_FOUND');
  }

  try {
    await prisma.project.delete({
      where: { id },
    });
    return { id };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new AppError(
        `Project '${id}' was not found.`,
        404,
        'PROJECT_NOT_FOUND'
      );
    }
    throw error;
  }
}

/**
 * Adds a new ImpactMetric to an existing project.
 */
export async function addProjectMetric(
  projectId: string,
  input: CreateMetricInput
): Promise<ImpactMetric> {
  if (!isValidUuid(projectId)) {
    throw new AppError(
      `Project '${projectId}' was not found.`,
      404,
      'PROJECT_NOT_FOUND'
    );
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true },
  });

  if (!project) {
    throw new AppError(
      `Project '${projectId}' was not found.`,
      404,
      'PROJECT_NOT_FOUND'
    );
  }

  return prisma.impactMetric.create({
    data: {
      projectId,
      metricTitle: input.metricTitle,
      targetValue: new Prisma.Decimal(input.targetValue.toFixed(2)),
      achievedValue: new Prisma.Decimal((input.achievedValue ?? 0).toFixed(2)),
      unit: input.unit,
    },
  });
}

/**
 * Updates an existing ImpactMetric scoped to the specified project.
 */
export async function updateProjectMetric(
  projectId: string,
  metricId: string,
  input: UpdateMetricInput
): Promise<ImpactMetric> {
  if (!isValidUuid(projectId) || !isValidUuid(metricId)) {
    throw new AppError(
      `Impact metric '${metricId}' for project '${projectId}' was not found.`,
      404,
      'METRIC_NOT_FOUND'
    );
  }

  const existing = await prisma.impactMetric.findFirst({
    where: { id: metricId, projectId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(
      `Impact metric '${metricId}' for project '${projectId}' was not found.`,
      404,
      'METRIC_NOT_FOUND'
    );
  }

  const updateData: Prisma.ImpactMetricUpdateInput = {};

  if (input.metricTitle !== undefined) updateData.metricTitle = input.metricTitle;
  if (input.targetValue !== undefined) {
    updateData.targetValue = new Prisma.Decimal(input.targetValue.toFixed(2));
  }
  if (input.achievedValue !== undefined) {
    updateData.achievedValue = new Prisma.Decimal(input.achievedValue.toFixed(2));
  }
  if (input.unit !== undefined) updateData.unit = input.unit;

  return prisma.impactMetric.update({
    where: { id: metricId },
    data: updateData,
  });
}

/**
 * Deletes an ImpactMetric scoped to the specified project (SUPER_ADMIN only).
 */
export async function deleteProjectMetric(
  projectId: string,
  metricId: string
): Promise<{ id: string; projectId: string }> {
  if (!isValidUuid(projectId) || !isValidUuid(metricId)) {
    throw new AppError(
      `Impact metric '${metricId}' for project '${projectId}' was not found.`,
      404,
      'METRIC_NOT_FOUND'
    );
  }

  const existing = await prisma.impactMetric.findFirst({
    where: { id: metricId, projectId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(
      `Impact metric '${metricId}' for project '${projectId}' was not found.`,
      404,
      'METRIC_NOT_FOUND'
    );
  }

  await prisma.impactMetric.delete({
    where: { id: metricId },
  });

  return { id: metricId, projectId };
}
