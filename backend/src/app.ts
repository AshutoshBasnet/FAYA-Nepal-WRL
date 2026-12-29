import express, { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import prisma from './config/db';
import authRouter from './modules/auth/auth.routes';
import contactRouter from './modules/contacts/contact.routes';
import noticeRouter from './modules/notices/notice.routes';
import programRouter from './modules/programs/program.routes';
import projectRouter from './modules/projects/project.routes';
import publicationRouter from './modules/publications/publication.routes';
import vacancyRouter from './modules/vacancies/vacancy.routes';
import { ApiResponse } from './types/api.types';
import { AppError } from './utils/AppError';

const app = express();

const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:3000';

/**
 * Cross-Origin & HttpOnly Cookie Behavior (Next.js :3000 <-> Express API :5000):
 * - In browsers, cookies are scoped by host, scheme, and path (NOT port), so
 *   http://localhost:3000 and http://localhost:5000 share the same site ("same-site").
 * - Setting `credentials: true` with an explicit `origin` (never '*') allows the browser
 *   to store `Set-Cookie` HttpOnly + SameSite=Strict refresh cookies from the API and
 *   automatically attach them on subsequent requests to `/api/v1/auth`.
 * - Frontend callers MUST opt into credentialed requests:
 *     - fetch(url, { credentials: 'include' })
 *     - axios.create({ baseURL: ..., withCredentials: true })
 */
app.use(
  cors({
    origin: clientOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

interface HealthCheckData {
  status: 'UP' | 'DEGRADED';
  database: 'CONNECTED' | 'DISCONNECTED';
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
}

/**
 * Health check endpoint verifying API readiness and PostgreSQL connectivity.
 */
app.get('/api/v1/health', async (_req: Request, res: Response) => {
  const basePayload = {
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };

  try {
    await prisma.$queryRaw`SELECT 1`;

    const response: ApiResponse<HealthCheckData> = {
      success: true,
      data: {
        status: 'UP',
        database: 'CONNECTED',
        ...basePayload,
      },
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    console.error('[Health Check] PostgreSQL connection failed:', error);

    const response: ApiResponse<HealthCheckData> = {
      success: false,
      data: {
        status: 'DEGRADED',
        database: 'DISCONNECTED',
        ...basePayload,
      },
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'API is running, but the PostgreSQL database is currently unreachable.',
      },
    };

    res.status(503).json(response);
  }
});

/**
 * Modular API v1 Routes
 */
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/programs', programRouter);
app.use('/api/v1/projects', projectRouter);
app.use('/api/v1/publications', publicationRouter);
app.use('/api/v1/vacancies', vacancyRouter);
app.use('/api/v1/contacts', contactRouter);
app.use('/api/v1/notices', noticeRouter);

/**
 * Fallback 404 handler for unmatched API routes.
 */
app.use((req: Request, res: Response) => {
  const response: ApiResponse<null> = {
    success: false,
    data: null,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  };

  res.status(404).json(response);
});

/**
 * Global error handler returning standardized JSON error envelopes.
 */
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    const response: ApiResponse<null> = {
      success: false,
      data: null,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    };

    res.status(err.statusCode).json(response);
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    const response: ApiResponse<null> = {
      success: false,
      data: null,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      },
    };

    res.status(400).json(response);
    return;
  }

  console.error('[Unhandled Error]', err);

  const response: ApiResponse<null> = {
    success: false,
    data: null,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message:
        process.env.NODE_ENV === 'production'
          ? 'An unexpected error occurred. Please try again later.'
          : err.message || 'An unexpected error occurred.',
    },
  };

  res.status(500).json(response);
});

export default app;
