import express, { Request, Response } from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { sendError, sendSuccess } from './utils/apiResponse';
import { errorHandler } from './middlewares/errorHandler';

const app = express();

// Enable CORS with credentials support for frontend cookie/auth requests
const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:3000';
app.use(
  cors({
    origin: allowedOrigin,
    credentials: true,
  })
);

// Parse incoming JSON and URL-encoded payloads
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// HTTP request logging
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Health check endpoint
app.get('/api/v1/health', (_req: Request, res: Response) => {
  sendSuccess(res, { status: 'UP' });
});

// Fallback 404 handler for unmatched routes
app.use((req: Request, res: Response) => {
  sendError(res, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`, 404);
});

// Global error-handling middleware (must be registered last)
app.use(errorHandler);

export default app;
