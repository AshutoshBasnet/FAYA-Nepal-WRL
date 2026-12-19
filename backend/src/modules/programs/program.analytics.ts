import { Prisma, ProjectStatus } from '@prisma/client';
import prisma from '../../config/db';
import { AppError } from '../../utils/AppError';

export type ProjectStatusBreakdown = Record<ProjectStatus, number>;

export interface ImpactMetricAnalyticsItem {
  id: string;
  metricTitle: string;
  targetValue: number;
  achievedValue: number;
  unit: string;
  completionPercentage: number;
}

export interface ProjectImpactBreakdown {
  id: string;
  title: string;
  slug: string;
  donorName: string;
  targetDistrict: string;
  status: ProjectStatus;
  budgetNPR: number | null;
  startDate: Date | null;
  endDate: Date | null;
  metricsSummary: {
    totalMetrics: number;
    totalTargetValue: number;
    totalAchievedValue: number;
    completionPercentage: number;
  };
  impactMetrics: ImpactMetricAnalyticsItem[];
}

export interface ProgramImpactSummary {
  program: {
    id: string;
    title: string;
    slug: string;
    summary: string | null;
    description: string;
    iconUrl: string | null;
    coverImageUrl: string | null;
    displayOrder: number;
    isActive: boolean;
  };
  totals: {
    totalProjects: number;
    projectsByStatus: ProjectStatusBreakdown;
    totalMetrics: number;
    totalTargetValue: number;
    totalAchievedValue: number;
    completionPercentage: number;
  };
  projects: ProjectImpactBreakdown[];
}

export interface ProgramWithProjectCount {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  iconUrl: string | null;
  coverImageUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  projectCount: number;
  _count: {
    projects: number;
  };
}

interface RawProgramWithProjects {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  description: string;
  iconUrl: string | null;
  coverImageUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  projects: Array<{
    id: string;
    title: string;
    slug: string;
    donorName: string;
    targetDistrict: string;
    status: ProjectStatus;
    budgetNPR: Prisma.Decimal | number | null;
    startDate: Date | null;
    endDate: Date | null;
    impactMetrics: Array<{
      id: string;
      metricTitle: string;
      targetValue: Prisma.Decimal | number;
      achievedValue: Prisma.Decimal | number;
      unit: string;
    }>;
  }>;
}

function toSafeNumber(value: Prisma.Decimal | number | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function roundToTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Computes a safe completion percentage, guarding against zero/negative targets,
 * empty metric sets, NaN, and Infinity.
 */
export function calculateSafeCompletionPercentage(
  achievedValue: number,
  targetValue: number
): number {
  if (
    !Number.isFinite(targetValue) ||
    targetValue <= 0 ||
    !Number.isFinite(achievedValue) ||
    achievedValue <= 0
  ) {
    return 0;
  }

  const percentage = (achievedValue / targetValue) * 100;
  if (!Number.isFinite(percentage)) {
    return 0;
  }

  return roundToTwoDecimals(percentage);
}

/**
 * Pure aggregation helper that computes status counts, target/achieved totals,
 * and safe completion percentages from a Program record with nested Projects & ImpactMetrics.
 */
export function computeProgramImpactSummary(
  program: RawProgramWithProjects
): ProgramImpactSummary {
  const projectsByStatus: ProjectStatusBreakdown = {
    PLANNING: 0,
    ACTIVE: 0,
    COMPLETED: 0,
    ON_HOLD: 0,
  };

  let programTotalMetrics = 0;
  let programTotalTarget = 0;
  let programTotalAchieved = 0;

  const projects: ProjectImpactBreakdown[] = program.projects.map((project) => {
    projectsByStatus[project.status] += 1;

    let projectTotalTarget = 0;
    let projectTotalAchieved = 0;

    const impactMetrics: ImpactMetricAnalyticsItem[] =
      project.impactMetrics.map((metric) => {
        const targetValue = toSafeNumber(metric.targetValue);
        const achievedValue = toSafeNumber(metric.achievedValue);

        projectTotalTarget += targetValue;
        projectTotalAchieved += achievedValue;

        return {
          id: metric.id,
          metricTitle: metric.metricTitle,
          targetValue: roundToTwoDecimals(targetValue),
          achievedValue: roundToTwoDecimals(achievedValue),
          unit: metric.unit,
          completionPercentage: calculateSafeCompletionPercentage(
            achievedValue,
            targetValue
          ),
        };
      });

    programTotalMetrics += impactMetrics.length;
    programTotalTarget += projectTotalTarget;
    programTotalAchieved += projectTotalAchieved;

    const budgetNPR =
      project.budgetNPR === null ? null : toSafeNumber(project.budgetNPR);

    return {
      id: project.id,
      title: project.title,
      slug: project.slug,
      donorName: project.donorName,
      targetDistrict: project.targetDistrict,
      status: project.status,
      budgetNPR,
      startDate: project.startDate,
      endDate: project.endDate,
      metricsSummary: {
        totalMetrics: impactMetrics.length,
        totalTargetValue: roundToTwoDecimals(projectTotalTarget),
        totalAchievedValue: roundToTwoDecimals(projectTotalAchieved),
        completionPercentage: calculateSafeCompletionPercentage(
          projectTotalAchieved,
          projectTotalTarget
        ),
      },
      impactMetrics,
    };
  });

  return {
    program: {
      id: program.id,
      title: program.title,
      slug: program.slug,
      summary: program.summary,
      description: program.description,
      iconUrl: program.iconUrl,
      coverImageUrl: program.coverImageUrl,
      displayOrder: program.displayOrder,
      isActive: program.isActive,
    },
    totals: {
      totalProjects: program.projects.length,
      projectsByStatus,
      totalMetrics: programTotalMetrics,
      totalTargetValue: roundToTwoDecimals(programTotalTarget),
      totalAchievedValue: roundToTwoDecimals(programTotalAchieved),
      completionPercentage: calculateSafeCompletionPercentage(
        programTotalAchieved,
        programTotalTarget
      ),
    },
    projects,
  };
}

/**
 * Fetches a Program by slug with its nested Projects and ImpactMetrics,
 * returning structured project status counts and safe impact aggregations.
 */
export async function getProgramImpactSummary(
  slug: string
): Promise<ProgramImpactSummary> {
  const normalizedSlug = slug.trim();
  if (!normalizedSlug) {
    throw new AppError(
      'Program slug is required.',
      400,
      'INVALID_PROGRAM_SLUG'
    );
  }

  const program = await prisma.program.findUnique({
    where: { slug: normalizedSlug },
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      description: true,
      iconUrl: true,
      coverImageUrl: true,
      displayOrder: true,
      isActive: true,
      projects: {
        orderBy: [{ status: 'asc' }, { startDate: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          slug: true,
          donorName: true,
          targetDistrict: true,
          status: true,
          budgetNPR: true,
          startDate: true,
          endDate: true,
          impactMetrics: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              metricTitle: true,
              targetValue: true,
              achievedValue: true,
              unit: true,
            },
          },
        },
      },
    },
  });

  if (!program) {
    throw new AppError(
      `Program with slug '${normalizedSlug}' was not found.`,
      404,
      'PROGRAM_NOT_FOUND'
    );
  }

  return computeProgramImpactSummary(program);
}

/**
 * Fetches all Programs with `_count` of linked Projects using selective projections
 * to avoid loading heavy `description` or nested project payloads on listing pages.
 */
export async function getAllProgramsWithProjectCounts(options?: {
  onlyActive?: boolean;
}): Promise<ProgramWithProjectCount[]> {
  const programs = await prisma.program.findMany({
    where: options?.onlyActive ? { isActive: true } : undefined,
    orderBy: [{ displayOrder: 'asc' }, { title: 'asc' }],
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      iconUrl: true,
      coverImageUrl: true,
      displayOrder: true,
      isActive: true,
      _count: {
        select: {
          projects: true,
        },
      },
    },
  });

  return programs.map((program) => ({
    ...program,
    projectCount: program._count.projects,
  }));
}
