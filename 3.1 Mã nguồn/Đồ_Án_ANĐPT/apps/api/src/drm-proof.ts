import { BadRequestException, ConflictException } from '@nestjs/common';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { db } from '../../../packages/database/client';
import { getObject } from '../../../packages/config/storage';
import { unseal } from '../../../packages/config/security';
import { run } from '../../video-worker/src/pipeline';

let proofRunning = false;
export async function proveDrm(episodeId: string) {
  if (proofRunning)
    throw new ConflictException('Đang có phép thử mã hóa chạy. Vui lòng thử lại sau.');
  proofRunning = true;
  try {
    return await executeProof(episodeId);
  } finally {
    proofRunning = false;
  }
}
async function executeProof(episodeId: string) {
  const asset = await db.videoAsset.findUnique({
    where: { episodeId },
    include: { key: true, episode: { include: { movie: true } } },
  });
  if (!asset?.key || asset.status !== 'READY' || asset.episode.movie.deletedAt || !asset.duration)
    throw new BadRequestException('Chọn video đã mã hóa và xử lý xong.');
  const dir = await mkdtemp(join(tmpdir(), 'comngon-drm-proof-'));
  try {
    const [init, segment] = await Promise.all([
      getObject(asset.mediaPrefix + '/v480_init.mp4'),
      getObject(asset.mediaPrefix + '/v480_1.m4s'),
    ]);
    const path = join(dir, 'encrypted.mp4');
    await writeFile(path, Buffer.concat([init, segment]));
    const key = unseal(asset.key.encryptedKey);
    let wrong = randomBytes(16).toString('hex');
    while (wrong === key) wrong = randomBytes(16).toString('hex');
    const decode = async (secret?: string) => {
      const output = await run(
        process.env.FFMPEG_PATH || 'ffmpeg',
        [
          '-v',
          'error',
          '-xerror',
          ...(secret ? ['-decryption_key', secret] : []),
          '-i',
          path,
          '-map',
          '0:v:0',
          '-frames:v',
          '1',
          '-f',
          'framemd5',
          '-',
        ],
        undefined,
        30000,
      );
      // A zero exit code alone is insufficient: require an actual decoded frame record.
      return /^\s*0,\s*-?\d+,\s*-?\d+,\s*\d+,\s*\d+,\s*[a-f0-9]{32}\s*$/m.test(output);
    };
    // Establish that the file and decoder work before interpreting negative checks.
    if (!(await decode(key))) throw new Error('DRM_PROOF_NO_DECODED_FRAME');
    const rejected = async (secret?: string) => {
      try {
        return !(await decode(secret));
      } catch (e: any) {
        if (e.message?.startsWith('MEDIA_PROCESS_FAILED_')) return true;
        throw e;
      }
    };
    const noKeyRejected = await rejected();
    const wrongKeyRejected = await rejected(wrong);
    const framePath = join(dir, 'decoded.jpg');
    await run(
      process.env.FFMPEG_PATH || 'ffmpeg',
      [
        '-v',
        'error',
        '-xerror',
        '-decryption_key',
        key,
        '-i',
        path,
        '-map',
        '0:v:0',
        '-frames:v',
        '1',
        '-vf',
        'scale=480:-2',
        '-y',
        framePath,
      ],
      undefined,
      30000,
    );
    const frame = 'data:image/jpeg;base64,' + (await readFile(framePath)).toString('base64');
    return {
      frame,
      executedAt: new Date().toISOString(),
      episodeId,
      movieTitle: asset.episode.movie.title,
      episodeTitle: asset.episode.title,
      cipher: 'AES-128 CENC',
      scope: 'Một khung hình từ segment 480p đang lưu trên máy chủ',
      noKeyRejected,
      wrongKeyRejected,
      correctKeyDecoded: true,
      passed: noKeyRejected && wrongKeyRejected,
    };
  } finally {
    // mkdtemp returns an owned, absolute child of the system temporary directory.
    await rm(dir, { recursive: true, force: true });
  }
}
