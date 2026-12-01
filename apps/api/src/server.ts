import 'dotenv/config';
import app from './app';
import prisma from './config/prisma';

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  console.log(`FAYA Nepal API server listening on port ${PORT}`);
});

// Graceful shutdown on termination signals
const shutdown = (signal: string) => {
  console.log(`${signal} received. Closing HTTP server...`);
  server.close(async () => {
    await prisma.$disconnect();
    console.log('HTTP server and database connection closed.');
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
