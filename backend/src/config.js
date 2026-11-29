import dotenv from 'dotenv';

dotenv.config();

const int = (value, fallback) => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

/** Runtime configuration. Secrets come from the environment only. */
export const config = Object.freeze({
  port: int(process.env.PORT, 8000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/vanivyappar',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me',
  accessTtl: process.env.ACCESS_TOKEN_TTL || '30m',
  refreshTtl: process.env.REFRESH_TOKEN_TTL || '7d',
  bcryptRounds: int(process.env.BCRYPT_ROUNDS, 10),
  mlUrl: (process.env.ML_SERVICE_URL || 'http://localhost:8001').replace(/\/+$/, ''),
  mlTimeoutMs: int(process.env.ML_TIMEOUT_MS, 5000),
  wisprApiKey: process.env.WISPR_API_KEY || '',
  wisprApiUrl:
    process.env.WISPR_API_URL ||
    'https://platform-api.wisprflow.ai/api/v1/dash/api',
  wisprTimeoutMs: int(process.env.WISPR_TIMEOUT_MS, 60000),
  wisprMaxRetries: int(process.env.WISPR_MAX_RETRIES, 3),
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
