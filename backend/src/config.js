import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const int = (value, fallback) => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

const nodeEnv = process.env.NODE_ENV || 'development';
// Development can start with no JWT_SECRET. The generated value is process-local
// only, so tokens stop working on restart. Production must supply its own secret.
const jwtSecret = process.env.JWT_SECRET
  || (nodeEnv === 'production' ? '' : randomBytes(32).toString('hex'));

/** Runtime configuration. Secrets come from the environment only. */
export const config = Object.freeze({
  port: int(process.env.PORT, 8000),
  nodeEnv,
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/vanivyappar',
  jwtSecret,
  accessTtl: process.env.ACCESS_TOKEN_TTL || '30m',
  refreshTtl: process.env.REFRESH_TOKEN_TTL || '7d',
  bcryptRounds: int(process.env.BCRYPT_ROUNDS, 10),
  mlUrl: (process.env.ML_SERVICE_URL || 'http://localhost:8001').replace(/\/+$/, ''),
  mlTimeoutMs: int(process.env.ML_TIMEOUT_MS, 5000),
  deepgramApiKey: process.env.DEEPGRAM_API_KEY || '',
  deepgramApiUrl:
    process.env.DEEPGRAM_API_URL ||
    'https://api.deepgram.com/v1/listen',
  deepgramModel: process.env.DEEPGRAM_MODEL || 'nova-3',
  deepgramTimeoutMs: int(process.env.DEEPGRAM_TIMEOUT_MS, 60000),
  deepgramMaxRetries: int(process.env.DEEPGRAM_MAX_RETRIES, 3),
  deepgramRetryDelayMs: int(process.env.DEEPGRAM_RETRY_DELAY_MS, 250),
  timezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  businessHoursStart: process.env.BUSINESS_HOURS_START || '09:00',
  businessHoursEnd: process.env.BUSINESS_HOURS_END || '21:00',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  seedOnStart: process.env.SEED_ON_START === '1',
  maxAudioBytes: 10 * 1024 * 1024,
  shortDraftMinutes: 10,
  largeDraftHours: 24,
  loginMaxAttempts: 5,
  loginWindowSeconds: 60,
});

/**
 * Production must provide real secrets. Development deliberately does not:
 * this keeps a fresh checkout runnable without any keys.
 */
export function assertProductionConfig() {
  if (config.nodeEnv !== 'production') return;
  const missing = ['MONGODB_URI', 'JWT_SECRET'].filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
  }
}

/** Non-secret capability flags for /api/health; values are never exposed. */
export function featureFlags(cfg = config) {
  return {
    auth: Boolean(cfg.jwtSecret),
    voice: Boolean(cfg.deepgramApiKey),
  };
}
