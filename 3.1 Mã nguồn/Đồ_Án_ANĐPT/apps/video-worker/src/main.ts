import 'dotenv/config';
import { createServer } from 'node:http';
import { Worker, Queue } from 'bullmq';
import { db } from '../../../packages/database/client';
import { processVideo } from './pipeline';
import { startResearchLoop } from './research';
async function main() {
  const health = createServer((_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ status: 'ok', service: 'ComNgon worker' }));
  });
  await new Promise<void>((resolve, reject) => {
    health.once('error', reject);
    health.listen(
      Number(process.env.WORKER_HEALTH_PORT || 4001),
      process.env.HOST || '127.0.0.1',
      resolve,
    );
  });
  void startResearchLoop();
  if (process.env.QUEUE_DRIVER === 'redis') {
    const connection = {
      host: process.env.REDIS_HOST || 'redis',
      port: Number(process.env.REDIS_PORT || 6379),
      password: process.env.REDIS_PASSWORD || undefined,
    };
    const queue = new Queue('video', { connection });
    queue.on('error', () => {});
    new Worker('video', (job) => processVideo(job.data.jobId), { connection, concurrency: 1 })
      .on('failed', () => console.error('Video job failed; inspect processing jobs.'))
      .on('error', () => console.error('Redis connection unavailable.'));
    const reconcile = async () => {
      const jobs = await db.videoProcessingJob.findMany({ where: { status: 'QUEUED' }, take: 100 });
      for (const job of jobs)
        await queue.add(
          'process',
          { jobId: job.id },
          { jobId: job.id + '-' + job.attempts, removeOnComplete: 100, removeOnFail: 100 },
        );
    };
    setInterval(() => {
      void reconcile().catch(() => {});
    }, 5000);
    await reconcile();
    console.log('BullMQ video worker ready');
  } else {
    console.log('Local PostgreSQL queue worker ready');
    while (true) {
      await db.videoProcessingJob.updateMany({
        where: {
          status: { in: ['TRANSCODING', 'ENCRYPTING', 'PACKAGING', 'CLAIMED'] },
          heartbeatAt: { lt: new Date(Date.now() - 120000) },
        },
        data: { status: 'FAILED', error: 'WORKER_INTERRUPTED' },
      });
      const job = await db.videoProcessingJob.findFirst({
        where: { status: 'QUEUED' },
        orderBy: { createdAt: 'asc' },
      });
      if (job) await processVideo(job.id).catch((e) => console.error(e.message));
      else await new Promise((r) => setTimeout(r, 2000));
    }
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
