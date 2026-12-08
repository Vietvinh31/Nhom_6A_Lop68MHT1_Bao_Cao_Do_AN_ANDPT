import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import http from 'node:http';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { writeFile, mkdir } from 'node:fs/promises';
import { db } from '../packages/database/client';
import { getObject } from '../packages/config/storage';
import { seal } from '../packages/config/security';
import { Client, adminClient } from './helpers';
import { largeVideoFixture } from './upload-fixture';
const tests: { name: string; passed: boolean }[] = [];
async function check(name: string, fn: () => Promise<void>) {
  await fn();
  tests.push({ name, passed: true });
  console.log('PASS ' + name);
}
async function main() {
  const admin = await adminClient();
  const movie = await db.movie.create({
    data: {
      title: 'Kiểm thử streaming upload',
      slug: 'stream-' + randomUUID(),
      description: 'Controlled multipart fixture',
      year: 2026,
      poster: '/art/mountain.jpg',
      backdrop: '/art/mountain.jpg',
      seasons: { create: { number: 1, title: 'Fixture' } },
    },
    include: { seasons: true },
  });
  const episode = await db.episode.create({
    data: {
      movieId: movie.id,
      seasonId: movie.seasons[0].id,
      number: 1,
      title: 'Large source fixture',
    },
  });
  const path = '/api/v1/admin/episodes/' + episode.id + '/upload';
  const bytes = await largeVideoFixture();
  const send = async (cookie: string, csrf: string, body: Buffer = bytes) => {
    const form = new FormData();
    form.append('video', new Blob([new Uint8Array(body)], { type: 'video/mp4' }), 'test.mp4');
    return fetch('http://localhost:3001' + path, {
      method: 'POST',
      headers: { Origin: 'http://localhost:3001', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: form,
      signal: AbortSignal.timeout(60000),
    });
  };
  try {
    await check('Streaming upload rejects anonymous credentials and wrong CSRF', async () => {
      assert.equal((await send('', 'fake', Buffer.from('test'))).status, 401);
      assert.equal((await send(admin.cookie, 'wrong', Buffer.from('test'))).status, 403);
    });
    await check('A USER token renamed to the admin cookie cannot upload', async () => {
      const user = new Client(),
        email = randomUUID() + '@example.test',
        password = 'Upload-fixture-password';
      await user.ok('/auth/register', { email, password, name: 'Upload denied fixture' });
      await user.ok('/auth/login', { email, password });
      assert.equal(
        (
          await send(
            user.cookie.replace('cn_session=', 'cn_admin_session='),
            user.csrf,
            Buffer.from('test'),
          )
        ).status,
        403,
      );
    });
    await check('Revoked password-only ADMIN cannot use the streaming upload route', async () => {
      const email = 'upload-mfa-' + randomUUID() + '@example.test',
        password = 'Upload-fixture-password';
      await db.user.create({
        data: {
          email,
          name: 'Kiểm thử upload cần MFA',
          roleName: 'ADMIN',
          passwordHash: await bcrypt.hash(password, 12),
          totpSecret: seal(authenticator.generateSecret()),
        },
      });
      const pending = new Client('http://localhost:3001');
      const login = await pending.ok('/auth/login', { email, password });
      assert.equal(login.mfaRequired, false);
      await pending.ok('/auth/logout', {});
      assert.equal((await send(pending.cookie, pending.csrf, Buffer.from('test'))).status, 401);
    });
    await check('Oversize Content-Length is rejected before reading hundreds of MB', async () => {
      const status = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          'http://localhost:3001' + path,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'multipart/form-data; boundary=test',
              'Content-Length': 502 * 1024 * 1024,
            },
          },
          (res) => {
            resolve(res.statusCode!);
            res.resume();
          },
        );
        req.on('error', reject);
        req.setTimeout(10000, () => req.destroy(new Error('timeout')));
        req.end();
      });
      assert.equal(status, 413);
    });
    await check('Invalid video signature returns JSON and creates no asset', async () => {
      const res = await send(admin.cookie, admin.csrf, Buffer.alloc(32, 'x'));
      assert.equal(res.status, 400);
      assert.match(res.headers.get('content-type') || '', /json/);
      assert.equal(await db.videoAsset.count({ where: { episodeId: episode.id } }), 0);
    });
    await check('16 MB multipart reaches API intact through the Admin Next route', async () => {
      const res = await send(admin.cookie, admin.csrf);
      assert.equal(res.status, 201);
      const data = await res.json();
      assert.ok(data.id);
      const asset = await db.videoAsset.findUniqueOrThrow({ where: { id: data.id } });
      assert.equal(Number(asset.bytes), bytes.length);
      const saved = await getObject(asset.sourcePath);
      const digest = (b: Buffer) => createHash('sha256').update(b).digest('hex');
      assert.equal(digest(saved), digest(bytes));
    });
    await check('Large upload still enters the encryption pipeline', async () => {
      let status = '';
      for (let i = 0; i < 60; i++) {
        const asset = await db.videoAsset.findUniqueOrThrow({ where: { episodeId: episode.id } });
        status = asset.status;
        if (['READY', 'FAILED'].includes(status)) break;
        await new Promise((r) => setTimeout(r, 1000));
      }
      assert.equal(status, 'READY');
    });
    await mkdir('docs/evidence', { recursive: true });
    await writeFile(
      'docs/evidence/upload-streaming.json',
      JSON.stringify({ executedAt: new Date(), fileBytes: bytes.length, tests }, null, 2),
    );
  } finally {
    await db.movie.update({ where: { id: movie.id }, data: { deletedAt: new Date() } });
  }
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
