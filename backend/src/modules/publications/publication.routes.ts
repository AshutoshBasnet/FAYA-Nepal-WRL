import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.middleware';
import {
  handleUploadError,
  uploadPdf,
} from '../../middlewares/upload.middleware';
import { validateRequest } from '../auth/auth.schema';
import {
  createPublicationHandler,
  deletePublicationHandler,
  getPublicationByIdHandler,
  listPublicationsHandler,
} from './publication.controller';
import { handlePublicationDownload } from './publication.download';
import { createPublicationSchema } from './publication.schema';

const publicationRouter = Router();

// Public Publications Hub routes
publicationRouter.get('/', listPublicationsHandler);
publicationRouter.get('/:id/download', handlePublicationDownload);
publicationRouter.get('/:id', getPublicationByIdHandler);

// Protected CMS management routes
publicationRouter.post(
  '/',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  uploadPdf.single('file'),
  handleUploadError,
  validateRequest(createPublicationSchema),
  createPublicationHandler
);

publicationRouter.delete(
  '/:id',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  deletePublicationHandler
);

export default publicationRouter;
