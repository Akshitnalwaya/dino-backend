import express from 'express';
import { config } from './config';
import { db } from './config/database';
import { router } from './routes';
import { errorHandler } from './middleware/errorHandler';

const app = express();

app.use(express.json());

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api/v1', router);

// Global error handler
app.use(errorHandler);

const server = app.listen(config.port, () => {
  console.log(`Wallet Service running on port ${config.port}`);
});

/**
 * Graceful shutdown handler
 * Closes HTTP server and database connections properly
 */
async function gracefulShutdown(signal: string): Promise<void> {
  console.log(`\n${signal} received. Starting graceful shutdown...`);

  // Stop accepting new connections
  server.close(async (err) => {
    if (err) {
      console.error('Error closing HTTP server:', err);
      process.exit(1);
    }

    console.log('HTTP server closed.');

    try {
      // Close database connection pool
      await db.destroy();
      console.log('Database connections closed.');
      process.exit(0);
    } catch (dbErr) {
      console.error('Error closing database connections:', dbErr);
      process.exit(1);
    }
  });

  // Force shutdown after 10 seconds if graceful shutdown fails
  setTimeout(() => {
    console.error('Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, 10000);
}

// Handle termination signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

export default app;
