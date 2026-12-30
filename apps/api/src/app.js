// Builds the Express app. It does not start listening, so tests can use it too.
import cookieParser from 'cookie-parser';
import express from 'express';
import { pool } from './db.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  });

  app.use('/api/auth', authRouter);

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
