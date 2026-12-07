import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.middleware';
import {
  createUserHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  refreshHandler,
} from './auth.controller';
import {
  createUserSchema,
  loginSchema,
  validateRequest,
} from './auth.schema';

const authRouter = Router();

// Public authentication endpoints
authRouter.post('/login', validateRequest(loginSchema), loginHandler);
authRouter.post('/refresh', refreshHandler);
authRouter.post('/logout', logoutHandler);

// Protected authenticated endpoints
authRouter.get('/me', authenticate, meHandler);
authRouter.post(
  '/users',
  authenticate,
  requireRole('SUPER_ADMIN'),
  validateRequest(createUserSchema),
  createUserHandler
);

export default authRouter;
