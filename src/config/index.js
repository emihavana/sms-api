import 'dotenv/config';
import path from 'node:path';

// Fail fast: better to crash at boot than halfway through a request
const required = ['DB_HOST', 'DB_USER', 'DB_NAME'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required env vars: ${missing.join(', ')}`);
  process.exit(1);
}
if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length < 12) {
  console.error('ADMIN_PASSWORD must be at least 12 characters');
  process.exit(1);
}
const int = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
};

export const config = {
  env: process.env.NODE_ENV || 'development',
  host: process.env.HOST || '127.0.0.1',
  port: int(process.env.PORT, 3000),

  db: {
    host: process.env.DB_HOST,
    port: int(process.env.DB_PORT, 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME,
  },

  // Absolute path so it works no matter where PM2 starts the process from
  authDir: path.resolve(process.env.AUTH_DIR || './auth'),

  logLevel: process.env.LOG_LEVEL || 'info',

  rateLimit: {
    windowMs: int(process.env.RATE_LIMIT_WINDOW_MS, 60000),
    max: int(process.env.RATE_LIMIT_MAX, 30),
  },

    sendDelay: {
    minMs: int(process.env.SEND_DELAY_MIN_MS, 2000),
    maxMs: int(process.env.SEND_DELAY_MAX_MS, 6000),
    // Most messages allowed to wait in line per instance
    maxQueue: int(process.env.SEND_QUEUE_MAX, 20),
  },
    admin: {
    // Dashboard stays switched off unless a password is set
    password: process.env.ADMIN_PASSWORD || '',
  },
    signup: {
      enabled: process.env.SIGNUP_ENABLED === 'true',
      code: process.env.SIGNUP_CODE || '',
      maxInstances: int(process.env.MAX_INSTANCES, 20),
      unlinkedTtlHours: int(process.env.UNLINKED_TTL_HOURS, 24),
    },
};