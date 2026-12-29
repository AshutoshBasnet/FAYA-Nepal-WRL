import { Router } from 'express';
import { contactRateLimiter } from '../../middlewares/rateLimit.middleware';
import { validateRequest } from '../auth/auth.schema';
import { createContactInquiryHandler } from './contact.controller';
import { createContactSchema } from './contact.schema';

const contactRouter = Router();

// Public contact inquiry submission (rate limited + honeypot validation)
contactRouter.post(
  '/',
  contactRateLimiter,
  validateRequest(createContactSchema),
  createContactInquiryHandler
);

export default contactRouter;
