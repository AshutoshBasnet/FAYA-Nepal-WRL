import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import morgan from 'morgan';
import prisma from './config/prisma';
import { sendError, sendSuccess } from './utils/apiResponse';
import { AppError, errorHandler } from './middlewares/errorHandler';

const app = express();

// Enable CORS with credentials support for frontend cookie/auth requests
const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:3000';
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

// Health check endpoint verifying API uptime and PostgreSQL connectivity
app.get('/api/v1/health', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    sendSuccess(res, { status: 'UP', database: 'CONNECTED' });
  } catch (error) {
    console.error('[Health Check] Database connection failed:', error);
    next(new AppError('Database connection failed', 503, 'DATABASE_UNAVAILABLE'));
  }
});

// Fallback 404 handler for unmatched routes
app.use((req: Request, res: Response) => {
  sendError(res, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`, 404);
});

// Global error-handling middleware (must be registered last)
app.use(errorHandler);

export default app;
