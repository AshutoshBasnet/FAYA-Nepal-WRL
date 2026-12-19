import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.middleware';
import { validateRequest } from '../auth/auth.schema';
import {
  createProgramHandler,
  deleteProgramHandler,
  getProgramBySlugHandler,
  listProgramsHandler,
  updateProgramHandler,
} from './program.controller';
import { createProgramSchema, updateProgramSchema } from './program.schema';

const programRouter = Router();

// Public routes
programRouter.get('/', listProgramsHandler);
programRouter.get('/:slug', getProgramBySlugHandler);

// Protected CMS management routes
programRouter.post(
  '/',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  validateRequest(createProgramSchema),
  createProgramHandler
);

programRouter.put(
  '/:id',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  validateRequest(updateProgramSchema),
  updateProgramHandler
);

programRouter.delete(
  '/:id',
  authenticate,
  requireRole('SUPER_ADMIN'),
  deleteProgramHandler
);

export default programRouter;
