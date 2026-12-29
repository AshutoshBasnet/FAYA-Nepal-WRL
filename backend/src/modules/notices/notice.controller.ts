import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import * as noticeService from './notice.service';

/**
 * GET /api/v1/notices/flash
 */
export async function getFlashNoticesHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const notices = await noticeService.getFlashNotices();

    const response: ApiResponse<typeof notices> = {
      success: true,
      data: notices,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}
