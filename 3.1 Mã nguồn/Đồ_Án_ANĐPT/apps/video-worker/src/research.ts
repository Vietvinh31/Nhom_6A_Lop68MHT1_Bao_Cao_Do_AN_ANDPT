import { randomBytes } from 'node:crypto';
import { mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { db } from '../../../packages/database/client';
import { getObject, putObject } from '../../../packages/config/storage';
import { seal } from '../../../packages/config/security';
import { run } from './pipeline';
const python = process.env.PYTHON_PATH || 'python';
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const script = resolve('research/watermark.py');
async function py(args: string[]) {
  return JSON.parse(await run(python, [script, ...args]));
}
async function validate(path: string) {
  const meta = JSON.parse(
    await run(process.env.FFPROBE_PATH || 'ffprobe', [
      '-v',
      'error',
      '-show_streams',
      '-show_format',
      '-of',
      'json',
      path,
    ]),
  );
  const v = meta.streams.find((s: any) => s.codec_type === 'video');
  const duration = Number(meta.format.duration);
  if (
    !v ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 30.1 ||
    v.width > 1920 ||
    v.height > 1080
  )
    throw new Error('RESEARCH_VIDEO_LIMIT');
}
async function fingerprint(id: string, work: string) {
  const row = await db.fingerprintRecord.findUniqueOrThrow({
    where: { id },
    include: { episode: { include: { asset: true, movie: true } } },
  });
  if (!row.episode.movie.demo || !row.episode.asset || row.episode.asset.duration > 30)
    throw new Error('DEMO_ONLY');
  const source = join(work, 'source.mp4');
  await writeFile(source, await getObject(row.episode.asset.sourcePath));
  await validate(source);
  const metrics = await py([
    'embed-video',
    '--input',
    source,
    '--output',
    join(work, 'marked.avi'),
    '--code',
    row.code,
  ]);
  await run(ffmpeg, [
    '-y',
    '-v',
    'error',
    '-i',
    join(work, 'marked.avi'),
    '-i',
    source,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0?',
    '-vf',
    'scale=-2:480',
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    '-g',
    '48',
    '-c:a',
    'aac',
    '-shortest',
    join(work, 'copy.mp4'),
  ]);
  const extracted = await py(['extract-video', '--input', join(work, 'copy.mp4')]);
  if (!extracted.valid || extracted.code !== row.code || extracted.domain !== 'recipient')
    throw new Error('FINGERPRINT_NOT_RECOVERABLE');
  const trials = [{ attack: 'h264_crf20_480p', ...extracted, identified: true }];
  for (const [name, filter] of [
    ['recompress_crf32', 'scale=-2:480'],
    ['resize_360p', 'scale=-2:360'],
    ['crop_10_percent', 'crop=iw*0.9:ih*0.9'],
  ] as const) {
    const path = join(work, name + '.mp4');
    await run(ffmpeg, [
      '-y',
      '-v',
      'error',
      '-i',
      join(work, 'copy.mp4'),
      '-vf',
      filter,
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '32',
      '-an',
      path,
    ]);
    const result = await py(['extract-video', '--input', path]);
    trials.push({
      attack: name,
      ...result,
      identified: result.valid && result.code === row.code && result.domain === 'recipient',
    });
  }
  const kid = randomBytes(16).toString('hex'),
    key = randomBytes(16).toString('hex');
  const meta = JSON.parse(
    await run(process.env.FFPROBE_PATH || 'ffprobe', [
      '-v',
      'error',
      '-show_streams',
      '-of',
      'json',
      join(work, 'copy.mp4'),
    ]),
  );
  const tracks = [
    'in=copy.mp4,stream=video,init_segment=v480_init.mp4,segment_template=v480_$Number$.m4s,drm_label=CONTENT',
  ];
  if (meta.streams.some((s: any) => s.codec_type === 'audio'))
    tracks.push(
      'in=copy.mp4,stream=audio,init_segment=audio_init.mp4,segment_template=audio_$Number$.m4s,drm_label=CONTENT',
    );
  await run(
    resolve(process.env.PACKAGER_PATH || '.tools/packager.exe'),
    [
      ...tracks,
      '--enable_raw_key_encryption',
      '--keys',
      `label=CONTENT:key_id=${kid}:key=${key}`,
      '--protection_scheme',
      'cenc',
      '--clear_lead',
      '0',
      '--segment_duration',
      '4',
      '--generate_static_live_mpd',
      '--mpd_output',
      'manifest.mpd',
    ],
    work,
  );
  const manifest = await readFile(join(work, 'manifest.mpd'), 'utf8');
  if (!manifest.includes('cenc') || manifest.includes(key)) throw new Error('CENC_VALIDATION');
  const check = join(work, 'cipher.mp4');
  await writeFile(
    check,
    Buffer.concat([
      await readFile(join(work, 'v480_init.mp4')),
      await readFile(join(work, 'v480_1.m4s')),
    ]),
  );
  let denied = false;
  try {
    await run(ffmpeg, ['-v', 'error', '-xerror', '-i', check, '-frames:v', '1', '-f', 'null', '-']);
  } catch {
    denied = true;
  }
  if (!denied) throw new Error('CLEAR_MEDIA');
  await run(ffmpeg, [
    '-v',
    'error',
    '-xerror',
    '-decryption_key',
    key,
    '-i',
    check,
    '-frames:v',
    '1',
    '-f',
    'null',
    '-',
  ]);
  const prefix = `fingerprints/${id}`;
  for (const file of await readdir(work))
    if (file === 'manifest.mpd' || file.endsWith('.m4s') || file.endsWith('_init.mp4'))
      await putObject(`${prefix}/${file}`, await readFile(join(work, file)));
  // Private laboratory evidence, never reachable through playback's filename allowlist.
  await putObject(`research/${id}/sample.mp4`, await readFile(join(work, 'copy.mp4')));
  for (const name of ['recompress_crf32', 'resize_360p', 'crop_10_percent'])
    await putObject(`research/${id}/${name}.mp4`, await readFile(join(work, name + '.mp4')));
  await db.fingerprintRecord.update({
    where: { id },
    data: {
      status: 'READY',
      mediaPrefix: prefix,
      kid,
      encryptedKey: seal(key),
      metrics: {
        ...metrics,
        trials,
        extractionSuccessRate: trials.filter((t) => t.identified).length / trials.length,
        noKeyRejected: true,
        correctKeyDecoded: true,
        limitations:
          'Single short demo; no collusion, rotation, arbitrary cropping or adversarial removal guarantees.',
      },
    },
  });
}
async function investigate(id: string, work: string) {
  const row = await db.tracingInvestigation.findUniqueOrThrow({ where: { id } });
  const file = join(work, 'evidence.mp4');
  await writeFile(file, await getObject(row.sourcePath!));
  await validate(file);
  const extracted = await py(['extract-video', '--input', file]);
  const matched =
    extracted.valid && extracted.domain === 'recipient'
      ? await db.fingerprintRecord.findUnique({ where: { code: extracted.code } })
      : null;
  await db.tracingInvestigation.update({
    where: { id },
    data: {
      status: 'ANALYZED',
      extractedCode: extracted.code,
      fingerprintId: matched?.id || null,
      result: {
        ...extracted,
        match: !!matched,
        conclusion: matched
          ? 'Có mã đối chiếu trong thí nghiệm; cần chứng cứ bổ sung, mã có thể bị giả mạo.'
          : 'Không đủ dữ liệu để đối chiếu; không suy đoán tài khoản.',
      },
    },
  });
}
async function watermark(id: string, work: string) {
  const row = await db.watermarkRecord.findUniqueOrThrow({ where: { id } });
  const metrics = await py(['lab', '--output', work, '--code', row.code]);
  for (const file of await readdir(work))
    if (file.endsWith('.png'))
      await putObject(`watermarks/${id}/${file}`, await readFile(join(work, file)), 'image/png');
  await db.watermarkRecord.update({ where: { id }, data: { status: 'COMPLETED', metrics } });
}
export async function researchTick() {
  // Same database-backed queue in both deployment modes; bounded concurrency = 1 per worker.
  for (const kind of ['fingerprintRecord', 'tracingInvestigation', 'watermarkRecord'] as const) {
    const model = db[kind] as any;
    await model.updateMany({
      where: { status: 'PROCESSING', heartbeatAt: { lt: new Date(Date.now() - 120000) } },
      data: { status: 'FAILED', error: 'WORKER_INTERRUPTED' },
    });
    const row = await model.findFirst({
      where: { status: 'QUEUED' },
      orderBy: { createdAt: 'asc' },
    });
    if (!row) continue;
    const claim = await model.updateMany({
      where: { id: row.id, status: 'QUEUED' },
      data: { status: 'PROCESSING', heartbeatAt: new Date() },
    });
    if (!claim.count) continue;
    const work = join(tmpdir(), 'comngon-research', row.id);
    await mkdir(work, { recursive: true });
    const pulse = setInterval(() => {
      void model
        .update({ where: { id: row.id }, data: { heartbeatAt: new Date() } })
        .catch(() => {});
    }, 10000);
    try {
      if (kind === 'fingerprintRecord') await fingerprint(row.id, work);
      else if (kind === 'tracingInvestigation') await investigate(row.id, work);
      else await watermark(row.id, work);
      await db.auditLog.create({
        data: { action: 'RESEARCH_COMPLETED', targetId: row.id, detail: kind },
      });
    } catch {
      await model.update({
        where: { id: row.id },
        data: { status: 'FAILED', error: 'RESEARCH_FAILED_CHECK_FORMAT_TOOLS_OR_LIMITS' },
      });
    } finally {
      clearInterval(pulse);
      await rm(work, { recursive: true, force: true });
    }
    return;
  }
}
export async function startResearchLoop() {
  while (true) {
    await researchTick().catch(() => console.error('Research queue unavailable.'));
    await new Promise((r) => setTimeout(r, 2000));
  }
}
