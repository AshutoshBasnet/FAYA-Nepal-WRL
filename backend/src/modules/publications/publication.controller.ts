import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import { AppError } from '../../utils/AppError';
import {
  CreatePublicationInput,
  listPublicationsQuerySchema,
} from './publication.schema';
import * as publicationService from './publication.service';

/**
 * GET /api/v1/publications
 */
export async function listPublicationsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsedQuery = listPublicationsQuerySchema.safeParse({
      category:
        typeof req.query.category === 'string' && req.query.category.trim()
          ? req.query.category.trim().toUpperCase()
          : undefined,
      fiscalYear:
        typeof req.query.fiscalYear === 'string' && req.query.fiscalYear.trim()
          ? req.query.fiscalYear
          : undefined,
      search:
        typeof req.query.search === 'string' && req.query.search.trim()
          ? req.query.search
          : undefined,
      page: req.query.page,
      limit: req.query.limit,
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

    const { items, meta } = await publicationService.listPublications(
      parsedQuery.data
    );

    const response: ApiResponse<typeof items> = {
      success: true,
      data: items,
      error: null,
      meta,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/publications/:id
 */
export async function getPublicationByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const publication = await publicationService.getPublicationById(
      req.params.id
    );

    const response: ApiResponse<typeof publication> = {
      success: true,
      data: publication,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/publications (SUPER_ADMIN, PROGRAM_EDITOR)
 */
export async function createPublicationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const input = req.body as CreatePublicationInput;
    const publication = await publicationService.createPublication(
      input,
      req.user.userId,
      req.file
    );

    const response: ApiResponse<typeof publication> = {
      success: true,
      data: publication,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/v1/publications/:id (SUPER_ADMIN, PROGRAM_EDITOR)
 */
export async function deletePublicationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deleted = await publicationService.deletePublication(req.params.id);

    const response: ApiResponse<{ id: string; message: string }> = {
      success: true,
      data: {
        id: deleted.id,
        message: 'Publication deleted successfully.',
      },
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}
