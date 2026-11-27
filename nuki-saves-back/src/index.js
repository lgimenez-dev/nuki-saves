import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
// import { BullMQAdapter } from '@bull-board/api/bullMQAdapter.js';
import { ExpressAdapter } from '@bull-board/express';
import { config } from './config/index.js';
import logger from './utils/logger.js';
import routes from './routes/index.js';
import { downloadQueue, cleanupQueue } from './services/queueService.js';
import { scheduleJobs } from './jobs/scheduleJobs.js';
import './workers/downloadWorker.js';
import './workers/cleanupWorker.js';

const app = express();

if (config.trustProxy) {
  app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy);
}

app.use(helmet());
app.use(cors({ origin: config.frontendOrigin }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Bull Board has no auth: only mounted when explicitly enabled (default: outside production)
if (config.bullBoardEnabled) {
  const bullBoardAdapter = new ExpressAdapter();
  bullBoardAdapter.setBasePath('/admin/queues');

  createBullBoard({
    queues: [new BullMQAdapter(downloadQueue), new BullMQAdapter(cleanupQueue)],
    serverAdapter: bullBoardAdapter,
  });
  app.use('/admin/queues', bullBoardAdapter.getRouter());
}

app.use('/', routes);

app.use((err, _req, res, _next) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

await scheduleJobs();

app.listen(config.port, () => {
  logger.info(`Server started on port ${config.port} [${config.nodeEnv}]`);
  if (config.bullBoardEnabled) logger.info('Bull Board enabled at /admin/queues');
});

export default app;
