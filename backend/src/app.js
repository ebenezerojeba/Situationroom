import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import env from './config/env.js';
import routes from './routes/index.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render's proxy
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, cb) {
        // Allow same-origin / server-to-server (no Origin header) and configured client origins only.
        if (!origin || env.CLIENT_ORIGINS.includes(origin)) return cb(null, true);
        return cb(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
      exposedHeaders: ['Content-Disposition'],
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  if (env.NODE_ENV !== 'test') app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 600,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: { message: 'Too many requests. Please slow down.' } },
    })
  );

  app.get('/', (_req, res) => res.json({ name: 'APC Lagos Election Operations and Situation Room API', docs: '/api/health' }));
  app.use('/api', routes);
  app.use(notFoundHandler);
  app.use((err, req, res, next) => {
    if (err?.message === 'Origin not allowed by CORS policy') return res.status(403).json({ error: { message: err.message } });
    return errorHandler(err, req, res, next);
  });
  return app;
}
