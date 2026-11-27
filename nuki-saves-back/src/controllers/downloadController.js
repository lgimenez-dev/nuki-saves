import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { downloadQueue } from '../services/queueService.js';
import { cancelDownload } from '../services/ytDlpService.js';
import { createDownloadLog } from '../services/logService.js';
import { detectPlatform } from '../utils/platformDetector.js';
import { config } from '../config/index.js';
import logger from '../utils/logger.js';

const downloadController = {
  async submit(req, res) {
    const { url, audioOnly, format, resolution, audioFormat, audioQuality, videoFormat, noWatermark, writeThumbnail, mode } = req.body;
    const ip = req.ip;
    const userAgent = req.get('user-agent') || '';
    const platform = detectPlatform(url);
    const jobId = uuidv4();

    const logId = await createDownloadLog({
      ip,
      userAgent,
      url,
      platform,
      status: 'processing',
      jobId,
    });

    await downloadQueue.add(
      'download',
      {
        url,
        options: {
          audioOnly: !!audioOnly,
          format: format || null,
          resolution: resolution || null,
          audioFormat: audioFormat || null,
          audioQuality: Number.isInteger(audioQuality) ? audioQuality : null,
          videoFormat: videoFormat || null,
          noWatermark: !!noWatermark,
          writeThumbnail: !!writeThumbnail,
          playlist: mode === 'multiple',
        },
        logId,
      },
      { jobId }
    );

    logger.info('Download queued', { url, jobId, platform });
    res.status(202).json({ jobId, status: 'queued' });
  },

  async status(req, res) {
    const { jobId } = req.params;
    const job = await downloadQueue.getJob(jobId);

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const state = await job.getState();

    if (state === 'completed') {
      const { filePath, thumbnailPath } = job.returnvalue;
      const filename = path.basename(filePath);
      const response = { jobId, status: 'completed', downloadUrl: `/files/${filename}` };
      if (thumbnailPath) response.thumbnailUrl = `/files/${path.basename(thumbnailPath)}`;
      return res.json(response);
    }

    if (state === 'failed') {
      return res.json({ jobId, status: 'failed', error: job.failedReason });
    }

    res.json({ jobId, status: state });
  },

  async cancel(req, res) {
    const { jobId } = req.params;
    const job = await downloadQueue.getJob(jobId);

    if (!job) return res.status(404).json({ error: 'Job not found' });

    const state = await job.getState();

    if (state === 'completed' || state === 'failed') {
      return res.status(409).json({ error: 'Job already finished' });
    }

    if (state === 'active') {
      await cancelDownload(jobId);
    } else {
      await job.remove();
    }

    logger.info('Download cancelled', { jobId });
    res.json({ jobId, status: 'cancelled' });
  },

  serveFile(req, res) {
    const filename = path.basename(req.params.filename);
    const filePath = path.resolve(config.tempDir, filename);
    res.download(filePath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'File not found' });
      }
    });
  },
};

export default downloadController;
