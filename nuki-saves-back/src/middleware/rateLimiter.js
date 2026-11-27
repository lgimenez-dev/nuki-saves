import { rateLimit } from 'express-rate-limit';
import { RateLimiterRedis } from 'rate-limiter-flexible';
import { Redis } from 'ioredis';
import { config } from '../config/index.js';

const redisClient = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
  enableOfflineQueue: false,
});

export const basicLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

const dailyLimiter = new RateLimiterRedis({
  storeClient: redisClient,
  keyPrefix: 'dl_daily',
  points: config.rateLimit.downloadPerDay,
  duration: 0, // 24 * 60 * 60,
});

const cooldownLimiter = new RateLimiterRedis({
  storeClient: redisClient,
  keyPrefix: 'dl_cooldown',
  points: 1,
  duration: config.rateLimit.downloadCooldownSecs,
});

export async function advancedDownloadLimiter(req, res, next) {
  const ip = req.ip;

  try {
    await cooldownLimiter.consume(ip);
    await dailyLimiter.consume(ip);
    next();
  } catch (err) {
    if (err.msBeforeNext !== undefined) {
      const retryAfter = Math.ceil(err.msBeforeNext / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Rate limit exceeded', retryAfterSeconds: retryAfter });
    }
    next(err);
  }
}
