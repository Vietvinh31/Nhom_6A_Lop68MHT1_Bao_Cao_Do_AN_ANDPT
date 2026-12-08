import 'dotenv/config';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { run, processVideo } from '../apps/video-worker/src/pipeline';
import { db } from '../packages/database/client';
import { importObject } from '../packages/config/storage';
async function main() {
  await mkdir('.runtime/demo', { recursive: true });
  const source = resolve('.runtime/demo/comngon-12s.mp4');
  await run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-y',
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=1280x720:rate=24',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:sample_rate=48000',
    '-t',
    '12',
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-shortest',
    source,
  ]);
  const movie = await db.movie.findUniqueOrThrow({
    where: { slug: 'hanh-trinh-binh-minh' },
    include: { episodes: true },
  });
  const episode = movie.episodes[0];
  if (await db.videoAsset.findUnique({ where: { episodeId: episode.id } })) {
    console.log('Demo asset exists; preserved.');
    return;
  }
  const sourcePath = `sources/${episode.id}/source.mp4`;
  const size = await importObject(sourcePath, source);
  const asset = await db.videoAsset.create({
    data: { episodeId: episode.id, sourcePath, bytes: BigInt(size), jobs: { create: {} } },
    include: { jobs: true },
  });
  await processVideo(asset.jobs[0].id);
  console.log(
    '12-second original test clip encoded at 480p/720p, encrypted with CENC; decode verification passed. Admin preview/verify is still required before publishing.',
  );
}
main().finally(() => db.$disconnect());
