import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import { CreateProgramInput, UpdateProgramInput } from './program.schema';
import * as programService from './program.service';

/**
 * GET /api/v1/programs
 */
export async function listProgramsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const onlyActive = req.query.active === 'true';
    const programs = await programService.listPrograms({ onlyActive });

    const response: ApiResponse<typeof programs> = {
      success: true,
      data: programs,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/programs/:slug
 */
export async function getProgramBySlugHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const summary = await programService.getProgramBySlug(req.params.slug);

    const response: ApiResponse<typeof summary> = {
      success: true,
      data: summary,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/programs (SUPER_ADMIN, PROGRAM_EDITOR)
 */
export async function createProgramHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateProgramInput;
    const program = await programService.createProgram(input);

    const response: ApiResponse<typeof program> = {
      success: true,
      data: program,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/v1/programs/:id (SUPER_ADMIN, PROGRAM_EDITOR)
 */
export async function updateProgramHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as UpdateProgramInput;
    const program = await programService.updateProgram(req.params.id, input);

    const response: ApiResponse<typeof program> = {
      success: true,
      data: program,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/v1/programs/:id (SUPER_ADMIN)
 */
export async function deleteProgramHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deleted = await programService.deleteProgram(req.params.id);

    const response: ApiResponse<{ id: string; message: string }> = {
      success: true,
      data: {
        id: deleted.id,
        message: 'Program deleted successfully.',
      },
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}
