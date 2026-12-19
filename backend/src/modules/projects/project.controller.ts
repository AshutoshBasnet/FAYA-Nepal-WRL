import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import {
  CreateMetricInput,
  CreateProjectInput,
  projectFilterQuerySchema,
  UpdateMetricInput,
  UpdateProjectInput,
} from './project.schema';
import * as projectService from './project.service';

/**
 * GET /api/v1/projects
 */
export async function listProjectsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsedQuery = projectFilterQuerySchema.safeParse({
      district:
        typeof req.query.district === 'string' && req.query.district.trim()
          ? req.query.district
          : undefined,
      donor:
        typeof req.query.donor === 'string' && req.query.donor.trim()
          ? req.query.donor
          : undefined,
      status:
        typeof req.query.status === 'string' && req.query.status.trim()
          ? req.query.status.trim().toUpperCase()
          : undefined,
      programId:
        typeof req.query.programId === 'string' && req.query.programId.trim()
          ? req.query.programId
          : undefined,
    });

    if (!parsedQuery.success) {
      const fieldErrors: Record<string, string[]> = {};

      for (const issue of parsedQuery.error.issues) {
        const field = issue.path.length > 0 ? issue.path.join('.') : '_query';
        if (!fieldErrors[field]) {
          fieldErrors[field] = [];
        }
        fieldErrors[field].push(issue.message);
      }

      const errorResponse: ApiResponse<null> = {
        success: false,
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Query parameter validation failed.',
          details: fieldErrors,
        },
      };

      res.status(400).json(errorResponse);
      return;
    }

    const projects = await projectService.listProjects(parsedQuery.data);

    const response: ApiResponse<typeof projects> = {
      success: true,
      data: projects,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/projects/:slug
 */
export async function getProjectBySlugHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const project = await projectService.getProjectBySlug(req.params.slug);

    const response: ApiResponse<typeof project> = {
      success: true,
      data: project,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/projects (SUPER_ADMIN, PROGRAM_EDITOR)
 */
export async function createProjectHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateProjectInput;
    const project = await projectService.createProject(input);

    const response: ApiResponse<typeof project> = {
      success: true,
      data: project,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/v1/projects/:id (SUPER_ADMIN, PROGRAM_EDITOR)
 */
export async function updateProjectHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as UpdateProjectInput;
    const project = await projectService.updateProject(req.params.id, input);

    const response: ApiResponse<typeof project> = {
      success: true,
      data: project,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/v1/projects/:id (SUPER_ADMIN)
 */
export async function deleteProjectHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deleted = await projectService.deleteProject(req.params.id);

    const response: ApiResponse<{ id: string; message: string }> = {
      success: true,
      data: {
        id: deleted.id,
        message: 'Project deleted successfully.',
      },
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/projects/:id/metrics (SUPER_ADMIN, PROGRAM_EDITOR)
 */
export async function addProjectMetricHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateMetricInput;
    const metric = await projectService.addProjectMetric(req.params.id, input);

    const response: ApiResponse<typeof metric> = {
      success: true,
      data: metric,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/v1/projects/:projectId/metrics/:metricId (SUPER_ADMIN, PROGRAM_EDITOR)
 */
export async function updateProjectMetricHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as UpdateMetricInput;
    const metric = await projectService.updateProjectMetric(
      req.params.projectId,
      req.params.metricId,
      input
    );

    const response: ApiResponse<typeof metric> = {
      success: true,
      data: metric,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/v1/projects/:projectId/metrics/:metricId (SUPER_ADMIN)
 */
export async function deleteProjectMetricHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deleted = await projectService.deleteProjectMetric(
      req.params.projectId,
      req.params.metricId
    );

    const response: ApiResponse<{
      id: string;
      projectId: string;
      message: string;
    }> = {
      success: true,
      data: {
        id: deleted.id,
        projectId: deleted.projectId,
        message: 'Impact metric deleted successfully.',
      },
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}
