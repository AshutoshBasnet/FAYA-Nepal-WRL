import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.middleware';
import { applicationRateLimiter } from '../../middlewares/rateLimit.middleware';
import {
  handleResumeUploadError,
  uploadResumePdf,
} from '../../middlewares/upload.middleware';
import { validateRequest } from '../auth/auth.schema';
import {
  applyToVacancyHandler,
  createVacancyHandler,
  getVacancyBySlugHandler,
  listVacanciesHandler,
} from './vacancy.controller';
import { createApplicationSchema, createVacancySchema } from './vacancy.schema';

const vacancyRouter = Router();

// Public Careers routes
vacancyRouter.get('/', listVacanciesHandler);
vacancyRouter.get('/:slug', getVacancyBySlugHandler);

// Public Application Intake (rate limited + PDF <= 5MB + honeypot validation)
vacancyRouter.post(
  '/:id/apply',
  applicationRateLimiter,
  uploadResumePdf.single('resume'),
  handleResumeUploadError,
  validateRequest(createApplicationSchema),
  applyToVacancyHandler
);

// Protected CMS management routes
vacancyRouter.post(
  '/',
  authenticate,
  requireRole('SUPER_ADMIN', 'HR_STAFF'),
  validateRequest(createVacancySchema),
  createVacancyHandler
);

export default vacancyRouter;
