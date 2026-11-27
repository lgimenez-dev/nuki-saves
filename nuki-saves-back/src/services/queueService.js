import { Queue } from 'bullmq';
import { config } from '../config/index.js';

export const connection = {
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
};

export const downloadQueue = new Queue('download', { connection });
export const cleanupQueue = new Queue('cleanup', { connection });
