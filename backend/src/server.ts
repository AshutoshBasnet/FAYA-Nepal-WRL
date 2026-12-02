import 'dotenv/config';
import app from './app';
import prisma from './config/db';

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  console.log(
    `[FAYA Nepal API] Server running on port ${PORT} (${process.env.NODE_ENV || 'development'})`
  );
});

/**
 * Gracefully closes the HTTP server and Prisma database pool on exit signals.
 */
const shutdown = (signal: string): void => {
  console.log(`[FAYA Nepal API] ${signal} received. Shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    console.log('[FAYA Nepal API] HTTP server and database connections closed.');
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
