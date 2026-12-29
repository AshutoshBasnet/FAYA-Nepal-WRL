import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import { CreateApplicationInput, CreateVacancyInput } from './vacancy.schema';
import * as vacancyService from './vacancy.service';

/**
 * GET /api/v1/vacancies
 */
export async function listVacanciesHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const vacancies = await vacancyService.listActiveVacancies();

    const response: ApiResponse<typeof vacancies> = {
      success: true,
      data: vacancies,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/vacancies/:slug
 */
export async function getVacancyBySlugHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const vacancy = await vacancyService.getVacancyBySlug(req.params.slug);

    const response: ApiResponse<typeof vacancy> = {
      success: true,
      data: vacancy,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/vacancies (SUPER_ADMIN, HR_STAFF)
 */
export async function createVacancyHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateVacancyInput;
    const vacancy = await vacancyService.createVacancy(input);

    const response: ApiResponse<typeof vacancy> = {
      success: true,
      data: vacancy,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/vacancies/:id/apply
 */
export async function applyToVacancyHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateApplicationInput;
    const application = await vacancyService.submitApplication(
      req.params.id,
      input,
      req.file
    );

    const response: ApiResponse<typeof application> = {
      success: true,
      data: application,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}
