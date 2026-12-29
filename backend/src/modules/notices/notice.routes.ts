import { Router } from 'express';
import { getFlashNoticesHandler } from './notice.controller';

const noticeRouter = Router();

// Public flash alerts feed
noticeRouter.get('/flash', getFlashNoticesHandler);

export default noticeRouter;
