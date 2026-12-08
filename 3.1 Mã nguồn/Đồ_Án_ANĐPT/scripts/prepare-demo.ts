import 'dotenv/config';
import { db } from '../packages/database/client';
import { adminClient } from '../tests/helpers';
import { processVideo } from '../apps/video-worker/src/pipeline';
import { importObject } from '../packages/config/storage';
import { resolve } from 'node:path';
async function main() {
  const admin = await adminClient();
  const movies = await db.movie.findMany({
    where: { demo: true, deletedAt: null },
    include: { episodes: { include: { asset: { include: { key: true } } } } },
  });
  for (const movie of movies) {
    for (const episode of movie.episodes) {
      let asset = episode.asset;
      if (!asset) {
        const sourcePath = `sources/${episode.id}/source.mp4`;
        const size = await importObject(sourcePath, resolve('.runtime/demo/comngon-12s.mp4'));
        const created = await db.videoAsset.create({
          data: { episodeId: episode.id, sourcePath, bytes: BigInt(size), jobs: { create: {} } },
          include: { jobs: true },
        });
        await processVideo(created.jobs[0].id);
        asset = await db.videoAsset.findUniqueOrThrow({
          where: { id: created.id },
          include: { key: true },
        });
      }
      if (asset.status !== 'READY') throw new Error('Asset not ready');
      const session = await admin.ok('/playback', { episodeId: episode.id, preview: true });
      await admin.ok(
        '/drm/clearkey/license',
        { kids: [Buffer.from(asset.key!.kid, 'hex').toString('base64url')], type: 'temporary' },
        { 'X-Playback-Session': session.id },
      );
      await admin.ok('/admin/assets/' + asset.id + '/verify', {});
      await admin.ok('/playback/' + session.id + '/close', {});
    }
    await admin.ok('/admin/movies/' + movie.id + '/publish', { published: true });
    console.log('Encrypted, decoded, authorized license checked and published: ' + movie.slug);
  }
  console.log('Demo catalog ready. Each episode has a unique key; no user rights pre-granted.');
}
main().finally(() => db.$disconnect());
