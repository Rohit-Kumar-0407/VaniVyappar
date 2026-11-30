import express from 'express';
import cors from 'cors';
import { config as defaultConfig, featureFlags } from './config.js';
import { MongoRepository } from './repositories/mongo.js';
import { createAuthService, createLoginRateLimiter } from './services/auth.js';
import { createMlClient } from './services/mlClient.js';
import { DeepgramSTT } from './services/stt.js';
import { authRouter } from './routes/auth.js';
import { textRouter } from './routes/text.js';
import { voiceRouter } from './routes/voice.js';
import { pendingRouter } from './routes/pending.js';
import { commitsRouter } from './routes/commits.js';
import {
  inventoryRouter, ordersRouter, deliveriesRouter, summaryRouter,
} from './routes/read.js';
import { importRouter } from './routes/importProducts.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';

/**
 * App factory. Dependencies are injectable so tests never need a live MongoDB or ML service.
 * Production passes nothing and receives the Mongoose repository + real HTTP clients.
 */
export function createApp(overrides = {}) {
  const cfg = overrides.cfg ?? defaultConfig;
  const repo = overrides.repo ?? new MongoRepository();
  const deps = {
    cfg,
    repo,
    authService: overrides.authService ?? createAuthService(repo, cfg),
    rateLimiter: overrides.rateLimiter ?? createLoginRateLimiter(cfg),
    mlClient: overrides.mlClient ?? createMlClient(cfg),
    stt: overrides.stt ?? new DeepgramSTT({
      apiKey: cfg.deepgramApiKey,
      apiUrl: cfg.deepgramApiUrl,
      model: cfg.deepgramModel,
      timeoutMs: cfg.deepgramTimeoutMs,
      maxRetries: cfg.deepgramMaxRetries,
      retryDelayMs: cfg.deepgramRetryDelayMs,
    }),
  };

  const app = express();
  app.disable('x-powered-by');

  // Serverless entrypoints (Vercel) use this hook to establish the Mongo
  // connection before any repository call. Local `server.js` connects first,
  // so it does not pass a hook and behaviour is unchanged.
  if (typeof overrides.before === 'function') {
    app.use((req, _res, next) => {
      if (req.path === '/health' || req.path === '/api/health') { next(); return; }
      Promise.resolve(overrides.before()).then(() => next(), next);
    });
  }

  app.use(cors({ origin: cfg.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '2mb' }));

  // Public Vercel traffic enters the backend under /api/*, so expose the
  // health check there as well as at the internal /health path.
  // Health exposes only booleans, never secret values.
  app.get(['/health', '/api/health'], (_req, res) => res.json({
    status: 'ok',
    features: featureFlags(cfg),
  }));
  app.use('/api/auth', authRouter(deps));
  app.use('/api/text', textRouter(deps));
  app.use('/api/voice', voiceRouter(deps));
  app.use('/api/pending', pendingRouter(deps));
  app.use('/api/commits', commitsRouter(deps));
  app.use('/api/inventory', inventoryRouter(deps));
  app.use('/api/orders', ordersRouter(deps));
  app.use('/api/deliveries', deliveriesRouter(deps));
  app.use('/api/summary', summaryRouter(deps));
  app.use('/api/import', importRouter(deps));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
