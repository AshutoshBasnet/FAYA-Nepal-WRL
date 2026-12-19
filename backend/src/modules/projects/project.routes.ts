import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.middleware';
import { validateRequest } from '../auth/auth.schema';
import {
  addProjectMetricHandler,
  createProjectHandler,
  deleteProjectHandler,
  deleteProjectMetricHandler,
  getProjectBySlugHandler,
  listProjectsHandler,
  updateProjectHandler,
  updateProjectMetricHandler,
} from './project.controller';
import {
  createMetricSchema,
  createProjectSchema,
  updateMetricSchema,
  updateProjectSchema,
} from './project.schema';

const projectRouter = Router();

// Public project directory & detail routes
projectRouter.get('/', listProjectsHandler);
projectRouter.get('/:slug', getProjectBySlugHandler);

// Protected project management routes
projectRouter.post(
  '/',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  validateRequest(createProjectSchema),
  createProjectHandler
);

projectRouter.put(
  '/:id',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  validateRequest(updateProjectSchema),
  updateProjectHandler
);

projectRouter.delete(
  '/:id',
  authenticate,
  requireRole('SUPER_ADMIN'),
  deleteProjectHandler
);

// Protected impact metric management routes
projectRouter.post(
  '/:id/metrics',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  validateRequest(createMetricSchema),
  addProjectMetricHandler
);

projectRouter.patch(
  '/:projectId/metrics/:metricId',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  validateRequest(updateMetricSchema),
  updateProjectMetricHandler
);

projectRouter.delete(
  '/:projectId/metrics/:metricId',
  authenticate,
  requireRole('SUPER_ADMIN'),
  deleteProjectMetricHandler
);

export default projectRouter;
