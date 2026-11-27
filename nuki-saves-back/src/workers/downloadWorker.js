import { Worker } from 'bullmq';
import fs from 'fs-extra';
import { downloadMedia, downloadPlaylist } from '../services/ytDlpService.js';
import { updateDownloadLog } from '../services/logService.js';
import { connection } from '../services/queueService.js';
import logger from '../utils/logger.js';

const downloadWorker = new Worker('download', async (job) => {
  const { url, options, logId } = job.data;
  const startTime = Date.now();

  try {
    const download = options.playlist ? downloadPlaylist : downloadMedia;
    const { filePath, thumbnailPath } = await download(url, options, job.id);
    const processingTime = Date.now() - startTime;
    const stat = await fs.stat(filePath);

    await updateDownloadLog(logId, {
      status: 'success',
      fileSize: stat.size,
      processingTime,
    });

    return { filePath, thumbnailPath };
  } catch (err) {
    await updateDownloadLog(logId, {
      status: 'failed',
      processingTime: Date.now() - startTime,
      errorMessage: err.message,
    });
    throw err;
  }
}, { connection });

downloadWorker.on('failed', (job, err) => {
  logger.error('Download job failed', { jobId: job?.id, error: err.message });
});

export default downloadWorker;
