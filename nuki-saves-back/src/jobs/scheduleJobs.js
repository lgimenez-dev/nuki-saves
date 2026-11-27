import { cleanupQueue } from '../services/queueService.js';

export async function scheduleJobs() {
  await cleanupQueue.add(
    'cleanup',
    {},
    { repeat: { every: 5 * 60 * 1000 }, removeOnComplete: true }
  );
}
