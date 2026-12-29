import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import { CreateContactInput } from './contact.schema';
import * as contactService from './contact.service';

/**
 * POST /api/v1/contacts
 */
export async function createContactInquiryHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateContactInput;
    const inquiry = await contactService.createContactInquiry(input);

    const response: ApiResponse<typeof inquiry> = {
      success: true,
      data: inquiry,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}
