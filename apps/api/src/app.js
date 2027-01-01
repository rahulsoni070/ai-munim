// Builds the Express app. It does not start listening, so tests can use it too.
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { pool } from './db.js';
import { requireLogin } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { generalLimit } from './middleware/rateLimit.js';
import { createAiRouter } from './routes/ai.js';
import { createAuthRouter } from './routes/auth.js';
import { shopRouter } from './routes/shop.js';
import { staffRouter } from './routes/staff.js';
import { serveWebsite } from './website.js';

export function createApp() {
  const app = express();

  // Our host puts exactly one proxy in front of us. This makes req.ip the real visitor.
  app.set('trust proxy', 1);

  app.use(helmet()); // safe default headers
  app.use('/api', generalLimit());
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  });

  // Open to everyone
  app.use('/api/auth', createAuthRouter());

  // Everything below needs a login
  app.use('/api/staff', requireLogin, staffRouter);
  app.use('/api/ai', requireLogin, createAiRouter());
  app.use('/api', requireLogin, shopRouter);

  app.use('/api', notFound);
  serveWebsite(app);
  app.use(errorHandler);
  return app;
}
