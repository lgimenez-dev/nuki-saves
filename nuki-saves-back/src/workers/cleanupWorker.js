import { Worker } from 'bullmq';
import fs from 'fs-extra';
import path from 'path';
import { config } from '../config/index.js';
import { connection } from '../services/queueService.js';
import logger from '../utils/logger.js';

const cleanupWorker = new Worker('cleanup', async () => {
  const maxAgeMs = config.maxFileAgeMins * 60 * 1000;
  const now = Date.now();

  const files = await fs.readdir(config.tempDir);
  let deleted = 0;

  for (const file of files) {
    const filePath = path.join(config.tempDir, file);
    const stat = await fs.stat(filePath);
    if (now - stat.mtimeMs > maxAgeMs) {
      await fs.remove(filePath);
      deleted++;
    }
  }

  logger.info('Cleanup job completed', { deleted });
  return { deleted };
}, { connection });

cleanupWorker.on('failed', (job, err) => {
  logger.error('Cleanup job failed', { error: err.message });
});

export default cleanupWorker;
