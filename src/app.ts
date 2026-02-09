import express from 'express';
import { config } from './config';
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

app.listen(config.port, () => {
  console.log(`Wallet Service running on port ${config.port}`);
});

export default app;
