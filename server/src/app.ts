import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env, isFirebaseConfigured, isGeminiConfigured } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import adminRoutes from './routes/admin.js';
import aiRoutes from './routes/ai.js';
import matchesRoutes from './routes/matches.js';
import notificationsRoutes from './routes/notifications.js';
import recoveriesRoutes from './routes/recoveries.js';
import reportsRoutes from './routes/reports.js';
import sessionRoutes from './routes/session.js';
import uploadsRoutes from './routes/uploads.js';
import usersRoutes from './routes/users.js';
import verificationsRoutes from './routes/verifications.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: env.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );

  app.use(express.json({ limit: '8mb' }));
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        firebaseConfigured: isFirebaseConfigured(),
        geminiConfigured: isGeminiConfigured(),
      },
    });
  });

  app.use('/api/session', sessionRoutes);
  app.use('/api/uploads', uploadsRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/matches', matchesRoutes);
  app.use('/api/verifications', verificationsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/recoveries', recoveriesRoutes);
  app.use('/api/admin', adminRoutes);

  // Serve built frontend in production (Google Cloud Run)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
