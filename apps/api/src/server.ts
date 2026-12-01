import 'dotenv/config';
import app from './app';

const PORT = Number(process.env.PORT) || 4000;

const server = app.listen(PORT, () => {
  console.log(`FAYA Nepal API server listening on port ${PORT}`);
});

// Graceful shutdown on termination signals
const shutdown = (signal: string) => {
  console.log(`${signal} received. Closing HTTP server...`);
  server.close(() => {
    console.log('HTTP server closed.');
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
