import 'dotenv/config';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { db } from '../../../packages/database/client';
import { seal } from '../../../packages/config/security';
import { getObject, putObject } from '../../../packages/config/storage';
export function run(
  command: string,
  args: string[],
  cwd?: string,
  timeoutMs = 30 * 60000,
): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let stderr = '';
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('MEDIA_PROCESS_TIMEOUT'));
    }, timeoutMs);
    child.stdout.on('data', (d) => {
      output = (output + d).slice(-200000);
    });
    child.stderr.on('data', (d) => {
      stderr = (stderr + d).slice(-4000);
    });
    child.on('error', () => {
      clearTimeout(timeout);
      reject(new Error('MEDIA_TOOL_UNAVAILABLE'));
    });
    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code === 0) resolvePromise(output);
      else {
        void stderr;
        reject(new Error('MEDIA_PROCESS_FAILED_' + code));
      }
    });
  });
}
export async function processVideo(jobId: string) {
  const job = await db.videoProcessingJob.findUnique({
    where: { id: jobId },
    include: { asset: true },
  });
  if (!job || !['QUEUED', 'CLAIMED'].includes(job.status)) return;
  const claimed = await db.videoProcessingJob.updateMany({
    where: { id: jobId, status: job.status },
    data: {
      status: 'TRANSCODING',
      attempts: { increment: 1 },
      heartbeatAt: new Date(),
      progress: 5,
    },
  });
  if (!claimed.count) return;
  const work = join(tmpdir(), 'comngon-media', jobId);
  await mkdir(work, { recursive: true });
  const pulse = setInterval(() => {
    void db.videoProcessingJob
      .update({ where: { id: jobId }, data: { heartbeatAt: new Date() } })
      .catch(() => {});
  }, 15000);
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  const ffprobe = process.env.FFPROBE_PATH || 'ffprobe';
  const packager = resolve(process.env.PACKAGER_PATH || '.tools/packager.exe');
  try {
    await db.videoAsset.update({
      where: { id: job.assetId },
      data: { status: 'PROCESSING', verifiedAt: null, verifiedBy: null },
    });
    const source = join(work, 'source.mp4');
    await writeFile(source, await getObject(job.asset.sourcePath));
    const info = JSON.parse(
      await run(ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', source]),
    );
    const video = info.streams.find((s: any) => s.codec_type === 'video');
    if (
      !video ||
      !Number.isFinite(Number(info.format.duration)) ||
      Number(info.format.duration) > 21600 ||
      Number(info.format.duration) <= 0
    )
      throw new Error('INVALID_VIDEO');
    // Only this bounded, silent promotional derivative may be served publicly.
    // The full source and encrypted movie remain in the private storage flow.
    const previewDuration = Math.min(8, Number(info.format.duration));
    const previewStart = Math.min(
      5,
      Math.max(0, (Number(info.format.duration) - previewDuration) / 4),
    );
    await run(ffmpeg, [
      '-y',
      '-v',
      'error',
      '-ss',
      String(previewStart),
      '-i',
      source,
      '-t',
      String(previewDuration),
      '-map',
      '0:v:0',
      '-an',
      '-sn',
      '-dn',
      '-vf',
      'scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=24',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      '-b:v',
      '900k',
      '-maxrate',
      '1200k',
      '-bufsize',
      '2400k',
      '-map_metadata',
      '-1',
      '-movflags',
      '+faststart',
      join(work, 'preview.mp4'),
    ]);
    for (const [name, filter] of [
      ['backdrop.jpg', 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720'],
      ['poster.jpg', 'scale=480:720:force_original_aspect_ratio=increase,crop=480:720'],
    ]) {
      await run(ffmpeg, [
        '-y',
        '-v',
        'error',
        '-ss',
        String(previewStart),
        '-i',
        source,
        '-map',
        '0:v:0',
        '-frames:v',
        '1',
        '-vf',
        filter,
        '-q:v',
        '3',
        '-update',
        '1',
        join(work, name),
      ]);
    }
    const promoInfo = JSON.parse(
      await run(ffprobe, [
        '-v',
        'error',
        '-show_streams',
        '-show_format',
        '-of',
        'json',
        join(work, 'preview.mp4'),
      ]),
    );
    const actualPreviewDuration = Number(promoInfo.format.duration);
    if (
      !Number.isFinite(actualPreviewDuration) ||
      actualPreviewDuration <= 0 ||
      actualPreviewDuration > 8 ||
      promoInfo.streams.some((stream: any) => stream.codec_type !== 'video')
    )
      throw new Error('INVALID_PUBLIC_PREVIEW');
    const heights = [480, 720].filter((h) => h <= video.height);
    if (!heights.length) heights.push(Math.floor(video.height / 2) * 2);
    const tracks: string[] = [];
    for (let i = 0; i < heights.length; i++) {
      const h = heights[i];
      const name = `video${h}.mp4`;
      await run(ffmpeg, [
        '-y',
        '-v',
        'error',
        '-i',
        source,
        '-map',
        '0:v:0',
        '-an',
        '-vf',
        `scale=-2:${h}`,
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-pix_fmt',
        'yuv420p',
        '-profile:v',
        'main',
        '-g',
        '48',
        '-keyint_min',
        '48',
        '-sc_threshold',
        '0',
        '-b:v',
        h >= 720 ? '1800k' : '800k',
        '-movflags',
        '+faststart',
        join(work, name),
      ]);
      tracks.push(
        `in=${name},stream=video,init_segment=v${h}_init.mp4,segment_template=v${h}_$Number$.m4s,drm_label=CONTENT`,
      );
      await db.videoProcessingJob.update({
        where: { id: jobId },
        data: { progress: 20 + Math.round(((i + 1) / heights.length) * 35) },
      });
    }
    if (info.streams.some((s: any) => s.codec_type === 'audio')) {
      await run(ffmpeg, [
        '-y',
        '-v',
        'error',
        '-i',
        source,
        '-map',
        '0:a:0',
        '-vn',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        join(work, 'audio.mp4'),
      ]);
      tracks.push(
        'in=audio.mp4,stream=audio,init_segment=audio_init.mp4,segment_template=audio_$Number$.m4s,drm_label=CONTENT',
      );
    }
    const protectedVideo = job.asset.drmEnabled;
    const kid = randomBytes(16).toString('hex'),
      key = randomBytes(16).toString('hex');
    await db.videoProcessingJob.update({
      where: { id: jobId },
      data: { status: protectedVideo ? 'ENCRYPTING' : 'PACKAGING', progress: 65 },
    });
    await run(
      packager,
      [
        ...tracks.map((track) =>
          protectedVideo ? track : track.replace(',drm_label=CONTENT', ''),
        ),
        ...(protectedVideo
          ? [
              '--enable_raw_key_encryption',
              '--keys',
              `label=CONTENT:key_id=${kid}:key=${key}`,
              '--protection_scheme',
              'cenc',
              '--clear_lead',
              '0',
            ]
          : []),
        '--segment_duration',
        '4',
        '--generate_static_live_mpd',
        '--mpd_output',
        'manifest.mpd',
      ],
      work,
    );
    const manifest = await readFile(join(work, 'manifest.mpd'), 'utf8');
    if (protectedVideo) {
      if (
        !manifest.includes('ContentProtection') ||
        !manifest.includes('cenc') ||
        manifest.includes(key)
      )
        throw new Error('MANIFEST_VALIDATION_FAILED');
      // A real decrypt/decode check catches corrupt encrypted output before READY.
      const init = await readFile(join(work, `v${heights[0]}_init.mp4`));
      const segment = await readFile(join(work, `v${heights[0]}_1.m4s`));
      await writeFile(join(work, 'encrypted-check.mp4'), Buffer.concat([init, segment]));
      let refusedWithoutKey = false;
      try {
        await run(ffmpeg, [
          '-v',
          'error',
          '-xerror',
          '-i',
          join(work, 'encrypted-check.mp4'),
          '-frames:v',
          '1',
          '-f',
          'null',
          '-',
        ]);
      } catch {
        refusedWithoutKey = true;
      }
      if (!refusedWithoutKey) throw new Error('CLEAR_LEAD_DETECTED');
      await run(ffmpeg, [
        '-v',
        'error',
        '-xerror',
        '-decryption_key',
        key,
        '-i',
        join(work, 'encrypted-check.mp4'),
        '-frames:v',
        '1',
        '-f',
        'null',
        '-',
      ]);
    } else {
      if (manifest.includes('ContentProtection') || manifest.includes('cenc:default_KID'))
        throw new Error('UNEXPECTED_ENCRYPTION');
      await writeFile(
        join(work, 'clear-check.mp4'),
        Buffer.concat([
          await readFile(join(work, `v${heights[0]}_init.mp4`)),
          await readFile(join(work, `v${heights[0]}_1.m4s`)),
        ]),
      );
      await run(ffmpeg, [
        '-v',
        'error',
        '-xerror',
        '-i',
        join(work, 'clear-check.mp4'),
        '-frames:v',
        '1',
        '-f',
        'null',
        '-',
      ]);
    }
    await db.videoProcessingJob.update({
      where: { id: jobId },
      data: { status: 'PACKAGING', progress: 85 },
    });
    const prefix = `${protectedVideo ? 'encrypted' : 'clear'}/${job.assetId}`;
    let bytes = 0;
    for (const file of await readdir(work)) {
      if (file === 'manifest.mpd' || file.endsWith('.m4s') || file.endsWith('_init.mp4')) {
        const data = await readFile(join(work, file));
        bytes += data.length;
        await putObject(
          `${prefix}/${file}`,
          data,
          file.endsWith('.mpd') ? 'application/dash+xml' : 'video/mp4',
        );
      }
    }
    const promoPrefix = `previews/${job.assetId}`;
    for (const file of ['preview.mp4', 'backdrop.jpg', 'poster.jpg']) {
      const data = await readFile(join(work, file));
      bytes += data.length;
      await putObject(
        `${promoPrefix}/${file}`,
        data,
        file.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg',
      );
    }
    await db.$transaction(async (tx) => {
      if (protectedVideo)
        await tx.drmKey.upsert({
          where: { assetId: job.assetId },
          create: { assetId: job.assetId, kid, encryptedKey: seal(key) },
          update: { kid, encryptedKey: seal(key), version: { increment: 1 } },
        });
      await tx.videoAsset.update({
        where: { id: job.assetId },
        data: {
          status: 'READY',
          duration: Number(info.format.duration),
          mediaPrefix: prefix,
          bytes: BigInt(bytes),
          previewPath: `${promoPrefix}/preview.mp4`,
          previewImagePath: `${promoPrefix}/backdrop.jpg`,
          posterPath: `${promoPrefix}/poster.jpg`,
          previewDuration: actualPreviewDuration,
          previewCreatedAt: new Date(),
        },
      });
      await tx.videoProcessingJob.update({
        where: { id: jobId },
        data: { status: 'COMPLETED', progress: 100, error: null },
      });
      await tx.auditLog.create({
        data: {
          action: protectedVideo ? 'VIDEO_ENCRYPTED' : 'VIDEO_PACKAGED_CLEAR',
          targetId: job.assetId,
          detail: `${protectedVideo ? 'CENC' : 'CLEAR DASH (no DRM)'} / ${heights.join(',')}p / validation decode OK`,
        },
      });
    });
  } catch (error: any) {
    await db.videoProcessingJob.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        error: error.message?.startsWith('MEDIA_')
          ? error.message
          : 'VIDEO_VALIDATION_OR_STORAGE_FAILED',
      },
    });
    await db.videoAsset.update({ where: { id: job.assetId }, data: { status: 'FAILED' } });
    throw new Error(
      'Video processing failed. Check tool paths, source format and storage configuration.',
    );
  } finally {
    clearInterval(pulse);
    await rm(work, { recursive: true, force: true });
  }
}
