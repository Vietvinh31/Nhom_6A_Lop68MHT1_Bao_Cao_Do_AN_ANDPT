import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { db } from '../packages/database/client';
import { seal } from '../packages/config/security';
import { Client, adminClient } from './helpers';
const results: { name: string; passed: boolean }[] = [];
async function check(name: string, run: () => Promise<void>) {
  await run();
  results.push({ name, passed: true });
  console.log('PASS ' + name);
}
async function main() {
  const admin = await adminClient();
  const user = new Client();
  await check(
    'Isolated viewer can log in without depending on owner credentials or entitlements',
    async () => {
      const email = randomUUID() + '@example.test';
      const password = randomUUID();
      await user.ok('/auth/register', { email, password, name: 'Demo verification viewer' });
      assert.equal((await user.ok('/auth/login', { email, password })).user.role, 'USER');
    },
  );
  await check('Public registration still rejects six-character passwords', async () => {
    assert.equal(
      (
        await new Client().request('/auth/register', {
          email: randomUUID() + '@example.test',
          name: 'Short password',
          password: '123456',
        })
      ).status,
      400,
    );
  });
  const secret = authenticator.generateSecret();
  const fixture = await db.user.create({
    data: {
      email: randomUUID() + '@example.test',
      name: 'MFA setup test',
      roleName: 'ADMIN',
      passwordHash: await bcrypt.hash('Fixture-password-2026', 12),
      totpPendingSecret: seal(secret),
    },
  });
  await check('Admin with pending or enrolled Authenticator logs in without OTP', async () => {
    for (const enrolled of [false, true]) {
      if (enrolled)
        await db.user.update({
          where: { id: fixture.id },
          data: { totpSecret: seal(secret), totpPendingSecret: null },
        });
      const client = new Client('http://localhost:3001');
      assert.equal(
        (await client.request('/auth/login', { email: fixture.email, password: 'wrong' })).status,
        401,
      );
      const login = await client.ok('/auth/login', {
        email: fixture.email,
        password: 'Fixture-password-2026',
      });
      assert.equal(login.mfaRequired, false);
      assert.equal(login.mfaEnrollmentRequired, false);
      assert.equal((await client.ok('/auth/me')).mfaRequired, false);
      assert.equal((await client.request('/admin/dashboard')).status, 200);
      await client.ok('/auth/logout', {});
      assert.equal((await client.request('/admin/dashboard')).status, 401);
    }
  });
  const movies = await admin.ok('/admin/movies');
  const movie = movies.find((m: any) => m.slug === 'chuyen-tau-cuoi');
  const other = movies.find((m: any) => m.slug === 'hen-ngay-nang');
  await check('Three new single-episode movies are locked and playback is denied', async () => {
    for (const slug of ['chuyen-tau-cuoi', 'hen-ngay-nang', 'bi-mat-duoi-bien']) {
      const m = movies.find((x: any) => x.slug === slug);
      assert.equal(m.kind, 'MOVIE');
      assert.equal(m.episodes.length, 1);
      assert.equal((await user.ok('/movies/' + m.id)).access, 'LOCKED');
      assert.equal((await user.request('/playback', { episodeId: m.episodes[0].id })).status, 403);
    }
  });
  await check(
    'DRM proof runs no-key, wrong-key, correct-key checks without disclosing keys',
    async () => {
      assert.equal(
        (await user.request('/admin/drm/proof', { episodeId: movie.episodes[0].id })).status,
        403,
      );
      const proof = await admin.ok('/admin/drm/proof', { episodeId: movie.episodes[0].id });
      assert.equal(proof.passed, true);
      assert.equal(proof.noKeyRejected, true);
      assert.equal(proof.wrongKeyRejected, true);
      assert.equal(proof.correctKeyDecoded, true);
      assert.equal('key' in proof, false);
      assert.equal('encryptedKey' in proof, false);
    },
  );
  await check(
    'Wrong-film code does not consume a redemption; correct scope can redeem it',
    async () => {
      const client = new Client();
      const email = randomUUID() + '@example.test',
        password = 'Fixture-password-2026';
      await client.ok('/auth/register', { email, password, name: 'Scoped code test' });
      await client.ok('/auth/login', { email, password });
      const code = await admin.ok('/admin/activation-codes', { movieId: movie.id });
      assert.equal(
        (await client.request('/activation-codes/redeem', { code: code.code, movieId: other.id }))
          .status,
        400,
      );
      assert.equal((await db.activationCode.findUniqueOrThrow({ where: { id: code.id } })).uses, 0);
      await client.ok('/activation-codes/redeem', { code: code.code, movieId: movie.id });
      assert.equal((await client.ok('/movies/' + movie.id)).access, 'ACTIVE');
    },
  );
  await mkdir('docs/evidence', { recursive: true });
  await writeFile(
    'docs/evidence/demo-usability.json',
    JSON.stringify({ executedAt: new Date(), results }, null, 2),
  );
  await db.user.update({ where: { id: fixture.id }, data: { blocked: true } });
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
