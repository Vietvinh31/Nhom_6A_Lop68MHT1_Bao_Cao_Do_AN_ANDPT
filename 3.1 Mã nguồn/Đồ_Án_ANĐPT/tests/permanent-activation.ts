import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { db } from '../packages/database/client';
import { entitlementActive } from '../packages/config/security';
import { adminClient, Client } from './helpers';
async function main() {
  const admin = await adminClient();
  const movie = (await admin.ok('/admin/movies')).find((m: any) => m.slug === 'bi-mat-duoi-bien');
  const clients: Client[] = [];
  for (let i = 0; i < 2; i++) {
    const c = new Client();
    const email = randomUUID() + '@example.test',
      password = randomUUID();
    await c.ok('/auth/register', { email, password, name: 'Permanent code fixture' });
    await c.ok('/auth/login', { email, password });
    clients.push(c);
  }
  const code = await admin.ok('/admin/activation-codes', {
    movieId: movie.id,
    codeHours: null,
    entitlementDays: null,
    maxUses: 1,
  });
  const results = await Promise.all(
    clients.map((c) => c.request('/activation-codes/redeem', { code: code.code })),
  );
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  const winner = results.findIndex((r) => r.status === 201),
    client = clients[winner],
    right = results[winner].data;
  assert.equal(right.expiresAt, null);
  const record = await db.activationCode.findUniqueOrThrow({ where: { id: code.id } });
  assert.equal(record.expiresAt, null);
  assert.equal(record.entitlementDays, null);
  assert.equal(record.uses, 1);
  assert.equal(await db.codeRedemption.count({ where: { codeId: code.id } }), 1);
  const stored = await db.entitlement.findUniqueOrThrow({ where: { id: right.id } });
  assert.equal(entitlementActive(stored, new Date('2100-01-01')), true);
  assert.equal(entitlementActive({ ...stored, revokedAt: new Date() }), false);
  assert.equal(entitlementActive({ ...stored, startsAt: new Date('2100-01-01') }), false);
  assert.equal((await client.request('/activation-codes/redeem', { code: code.code })).status, 400);
  const temporary = await admin.ok('/admin/activation-codes', {
    movieId: movie.id,
    entitlementDays: 7,
  });
  assert.equal(
    (await client.ok('/activation-codes/redeem', { code: temporary.code })).expiresAt,
    null,
  );
  const detail = await client.ok('/movies/' + movie.id);
  assert.equal(detail.access, 'ACTIVE');
  assert.equal(detail.expiresAt, null);
  const playback = await client.ok('/playback', { episodeId: movie.episodes[0].id });
  const key = await db.drmKey.findFirstOrThrow({
    where: { asset: { episodeId: movie.episodes[0].id } },
  });
  const license = () =>
    client.request(
      '/drm/clearkey/license',
      { kids: [Buffer.from(key.kid, 'hex').toString('base64url')] },
      { 'X-Playback-Session': playback.id },
    );
  const media = () =>
    client.request('/media/' + playback.id + '/manifest.mpd', undefined, {
      'X-Media-Token': playback.mediaToken,
    });
  assert.equal((await media()).status, 200);
  assert.equal((await license()).status, 201);
  await admin.ok('/admin/entitlements/' + right.id + '/revoke', {});
  assert.equal((await media()).status, 403);
  assert.equal((await license()).status, 403);
  assert.equal(
    (await client.request('/playback', { episodeId: movie.episodes[0].id })).status,
    403,
  );
  const disabled = await admin.ok('/admin/activation-codes', {
    movieId: movie.id,
    codeHours: null,
    entitlementDays: null,
  });
  await admin.ok('/admin/activation-codes/' + disabled.id + '/disable', {});
  assert.equal(
    (await client.request('/activation-codes/redeem', { code: disabled.code })).status,
    400,
  );
  assert.equal(
    (await admin.request('/admin/activation-codes', { movieId: movie.id, entitlementDays: 0 }))
      .status,
    400,
  );
  await writeFile(
    'docs/evidence/permanent-activation.json',
    JSON.stringify(
      {
        passed: true,
        checks: [
          'concurrent single use',
          'persisted null expiry',
          'future date and start/revoke checks',
          'no replay',
          'temporary code preserves permanent access',
          'catalog active',
          'media and license allowed',
          'revocation denies playback/media/license',
          'disabled code rejected',
          'invalid duration rejected',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'PASS permanent activation: concurrency, persistence, expiry, DRM boundaries and revocation',
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
