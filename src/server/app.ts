import cors from 'cors';
import express from 'express';
import { adminRouter } from './routes/adminRoutes.ts';
import { authRouter } from './routes/authRoutes.ts';
import { coreRouter } from './routes/coreRoutes.ts';
import { financeRouter } from './routes/financeRoutes.ts';
import { globalErrorHandler } from './utils/errors.ts';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  // Scoped CORS configuration (never wildcard '*' on authenticated endpoints)
  const allowedOrigins = new Set<string>();
  if (process.env.APP_URL) allowedOrigins.add(process.env.APP_URL.replace(/\/$/, ''));
  if (process.env.CORS_ALLOWED_ORIGINS) {
    for (const origin of process.env.CORS_ALLOWED_ORIGINS.split(',')) {
      const trimmed = origin.trim().replace(/\/$/, '');
      if (trimmed) allowedOrigins.add(trimmed);
    }
  }
  allowedOrigins.add('http://localhost:3000');
  allowedOrigins.add('http://127.0.0.1:3000');

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          // Same-origin / server-to-server / supertest requests
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/$/, '');
        if (allowedOrigins.has(normalized) || normalized.endsWith('.run.app')) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS policy'));
        }
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'bizsaathi-api', timezone: 'Asia/Kolkata' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api', coreRouter);
  app.use('/api', financeRouter);
  app.use('/api', adminRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  app.use(globalErrorHandler);

  return app;
}
