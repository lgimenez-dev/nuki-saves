import dotenv from 'dotenv';
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

export const config = {
  port: process.env.PORT || 3000,
  nodeEnv,
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  trustProxy: process.env.TRUST_PROXY || null,

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  },

  postgres: {
    host: process.env.PG_HOST || 'localhost',
    port: parseInt(process.env.PG_PORT) || 5432,
    database: process.env.PG_DATABASE || 'social_downloader',
    user: process.env.PG_USER || 'postgres',
    password: process.env.PG_PASSWORD || '',
  },

  ytDlpPath: process.env.YT_DLP_PATH || 'yt-dlp',
  ytDlpCookiesPath: process.env.YT_DLP_COOKIES_PATH || null,
  tempDir: './public/temp',
  maxFileAgeMins: parseInt(process.env.MAX_FILE_AGE_MINS) || 60,

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
    downloadPerDay: parseInt(process.env.DOWNLOAD_PER_DAY_LIMIT) || 10,
    downloadCooldownSecs: parseInt(process.env.DOWNLOAD_COOLDOWN_SECS) || 10,
  },

  // Defaults to on outside production; BULL_BOARD_ENABLED overrides it either way
  bullBoardEnabled: process.env.BULL_BOARD_ENABLED
    ? process.env.BULL_BOARD_ENABLED === 'true'
    : nodeEnv !== 'production',

  recaptcha: {
    enabled: process.env.RECAPTCHA_ENABLED === 'true',
    secretKey: process.env.RECAPTCHA_SECRET_KEY,
  },
};
