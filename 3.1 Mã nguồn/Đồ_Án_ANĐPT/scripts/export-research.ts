import 'dotenv/config';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { db } from '../packages/database/client';
import { getObject } from '../packages/config/storage';
async function main() {
  await mkdir('.runtime/research-demo', { recursive: true });
  const f = await db.fingerprintRecord.findFirst({
    where: { status: 'READY', revokedAt: null },
    include: { user: { select: { email: true } }, episode: { select: { title: true } } },
    orderBy: { createdAt: 'desc' },
  });
  if (f) {
    await writeFile(
      '.runtime/research-demo/recipient-sample.mp4',
      await getObject(`research/${f.id}/sample.mp4`),
    );
    await writeFile(
      '.runtime/research-demo/README.md',
      `# Mẫu điều tra có kiểm soát\n\nKhông phải vụ rò rỉ thật.\n\n- Mã nhúng: ${f.code}\n- Người nhận: ${f.user.email}\n- Tập: ${f.episode.title}\n\nAdmin → Security Center → Content Tracing → Mở điều tra → chọn recipient-sample.mp4.\nMẫu rõ giữ cục bộ, không public.\n`,
    );
  }
  const recorded = JSON.parse(await readFile('docs/evidence/watermark-research.json', 'utf8'));
  const w = await db.watermarkRecord.findFirst({
    where: { status: 'COMPLETED', code: recorded.trials[0].code },
    orderBy: { createdAt: 'desc' },
  });
  if (w)
    for (const name of ['original', 'watermarked'])
      await writeFile(
        `docs/evidence/watermark-${name}.png`,
        await getObject(`watermarks/${w.id}/${name}.png`),
      );
  console.log('Research evidence exported. See .runtime/research-demo and docs/evidence.');
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
