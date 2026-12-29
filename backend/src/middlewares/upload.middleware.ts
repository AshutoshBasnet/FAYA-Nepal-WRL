import path from 'path';
import { NextFunction, Request, Response } from 'express';
import multer, { FileFilterCallback } from 'multer';
import { ApiResponse } from '../types/api.types';
import { AppError } from '../utils/AppError';

export const MAX_PDF_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_RESUME_PDF_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const memoryStorage = multer.memoryStorage();

function pdfFileFilter(
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
): void {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isPdfMime = file.mimetype === 'application/pdf';
  const isPdfExt = ext === '.pdf';

  if (!isPdfMime || !isPdfExt) {
    cb(
      new AppError(
        'Only PDF files (application/pdf with .pdf extension) are allowed.',
        400,
        'INVALID_FILE_TYPE',
        {
          receivedMimeType: file.mimetype,
          receivedExtension: ext || 'none',
        }
      )
    );
    return;
  }

  cb(null, true);
}

/**
 * Multer instance configured with memoryStorage for direct Cloudinary streaming.
 * Enforces strict PDF MIME/extension checks and a 10 MB size cap.
 */
export const uploadPdf = multer({
  storage: memoryStorage,
  limits: {
    fileSize: MAX_PDF_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: pdfFileFilter,
});

/**
 * Converts Multer errors (e.g. LIMIT_FILE_SIZE) into standardized 400 ApiResponse payloads.
 */
export function handleUploadError(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (err instanceof multer.MulterError) {
    let code = 'UPLOAD_ERROR';
    let message = err.message || 'File upload failed.';

    if (err.code === 'LIMIT_FILE_SIZE') {
      code = 'FILE_TOO_LARGE';
      message = 'Uploaded PDF exceeds the maximum allowed size of 10 MB.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      code = 'UNEXPECTED_FILE_FIELD';
      message = `Unexpected file field '${err.field ?? ''}'. Expected field name 'file'.`;
    }

    const response: ApiResponse<null> = {
      success: false,
      data: null,
      error: { code, message },
    };

    res.status(400).json(response);
    return;
  }

  next(err);
}

/**
 * Multer instance configured for candidate resumes (PDF only, max 5 MB).
 */
export const uploadResumePdf = multer({
  storage: memoryStorage,
  limits: {
    fileSize: MAX_RESUME_PDF_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: pdfFileFilter,
});

/**
 * Converts Multer errors for resume uploads into standardized 400 ApiResponse payloads.
 */
export function handleResumeUploadError(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (err instanceof multer.MulterError) {
    let code = 'UPLOAD_ERROR';
    let message = err.message || 'Resume upload failed.';

    if (err.code === 'LIMIT_FILE_SIZE') {
      code = 'FILE_TOO_LARGE';
      message = 'Uploaded resume PDF exceeds the maximum allowed size of 5 MB.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      code = 'UNEXPECTED_FILE_FIELD';
      message = `Unexpected file field '${err.field ?? ''}'. Expected field name 'resume'.`;
    }

    const response: ApiResponse<null> = {
      success: false,
      data: null,
      error: { code, message },
    };

    res.status(400).json(response);
    return;
  }

  next(err);
}
