import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { db } from '../packages/database/client';
import { proveDrm } from '../apps/api/src/drm-proof';

async function main() {
  // Use the same real decoder checks as Admin, without inferred tool versions.
  const temp = resolve('.runtime/tmp');
  await mkdir(temp, { recursive: true });
  process.env.TEMP = process.env.TMP = process.env.TMPDIR = temp;
  const asset = await db.videoAsset.findFirstOrThrow({
    where: {
      status: 'READY',
      duration: { gt: 0, lte: 30 },
      episode: { movie: { demo: true, deletedAt: null } },
    },
    orderBy: { createdAt: 'desc' },
    select: { episodeId: true },
  });
  const proof = await proveDrm(asset.episodeId);
  if (!proof.passed) throw new Error('DRM proof failed. Inspect the selected demo asset.');
  await mkdir('docs/evidence', { recursive: true });
  await writeFile('docs/evidence/drm-proof.json', JSON.stringify(proof, null, 2));
  console.log('DRM proof PASS: no key rejected; wrong key rejected; correct key decoded.');
}
main()
  .catch(() => {
    console.error('DRM proof failed; check the demo asset, storage and FFmpeg configuration.');
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
