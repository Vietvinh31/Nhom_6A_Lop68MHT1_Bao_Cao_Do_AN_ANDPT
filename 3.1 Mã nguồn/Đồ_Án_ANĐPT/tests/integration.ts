import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { mkdir, writeFile } from 'node:fs/promises';
import { db } from '../packages/database/client';
import { signMedia, seal } from '../packages/config/security';
import { Client, adminClient } from './helpers';
const results: { name: string; passed: boolean }[] = [];
async function test(name: string, fn: () => Promise<void>) {
  await fn();
  results.push({ name, passed: true });
  console.log('PASS ' + name);
}
async function main() {
  const admin = await adminClient();
  const anonymous = new Client();
  const suffix = randomBytes(5).toString('hex');
  const a = new Client(),
    b = new Client();
  const password = randomBytes(16).toString('hex');
  let userA: any, userB: any;
  for (const [client, n] of [
    [a, 'a'],
    [b, 'b'],
  ] as const) {
    const created = await client.ok('/auth/register', {
      email: `integration-${suffix}-${n}@example.test`,
      name: `Integration ${n}`,
      password,
      role: 'ADMIN',
    });
    await client.ok('/auth/login', { email: created.user.email, password });
    if (n === 'a') userA = created.user;
    else userB = created.user;
  }
  const movies = await admin.ok('/admin/movies');
  const movie = movies.find((m: any) => m.slug === 'hanh-trinh-binh-minh');
  const other = movies.find((m: any) => m.slug === 'nhung-ngay-xanh');
  const episode = movie.episodes[0];
  const key = await db.drmKey.findFirstOrThrow({ where: { asset: { episodeId: episode.id } } });
  const otherKey = await db.drmKey.findFirstOrThrow({
    where: { asset: { episodeId: other.episodes[0].id } },
  });
  const kid = Buffer.from(key.kid, 'hex').toString('base64url');
  let session: any;
  await test('Admin password login permits dashboard; blocked account is still denied', async () => {
    const pending = new Client('http://localhost:3001');
    const fixture = await db.user.create({
      data: {
        email: `pending-admin-${suffix}@example.test`,
        name: 'Kiểm thử MFA · Admin',
        roleName: 'ADMIN',
        passwordHash: await bcrypt.hash(password, 12),
        totpSecret: seal(authenticator.generateSecret()),
      },
    });
    await pending.ok('/auth/login', {
      email: fixture.email,
      password,
    });
    assert.equal((await pending.request('/admin/dashboard')).status, 200);
    await db.user.update({ where: { id: fixture.id }, data: { blocked: true } });
    assert.equal((await pending.request('/admin/dashboard')).status, 401);
    assert.equal(
      (await pending.request('/playback', { episodeId: episode.id, preview: true })).status,
      401,
    );
    await db.user.update({ where: { id: fixture.id }, data: { blocked: false } });
    await pending.ok('/auth/logout', {});
  });
  await test('Popular catalog paginates actual playback counts', async () => {
    const catalog = await anonymous.ok('/movies?sort=popular&limit=100');
    assert.ok(
      catalog.items.every(
        (m: any, i: number) => !i || catalog.items[i - 1].viewCount >= m.viewCount,
      ),
    );
    const page = await anonymous.ok('/movies?sort=popular&limit=2&page=2');
    assert.deepEqual(
      page.items.map((m: any) => m.id),
      catalog.items.slice(2, 4).map((m: any) => m.id),
    );
  });
  await test('Dashboard access segments count distinct users', async () => {
    const dashboard = await admin.ok('/admin/dashboard');
    assert.ok(dashboard.usersWithAccess >= 0 && dashboard.usersPending >= 0);
    assert.ok(dashboard.usersWithAccess + dashboard.usersPending <= dashboard.users);
  });
  await test('Registration cannot select ADMIN role', async () => assert.equal(userA.role, 'USER'));
  await test('Unauthenticated playback denied', async () =>
    assert.equal((await anonymous.request('/playback', { episodeId: episode.id })).status, 401));
  await test('User cannot call Admin API', async () =>
    assert.equal((await a.request('/admin/dashboard')).status, 403));
  await test('User cannot upload through Admin API', async () =>
    assert.equal((await a.request('/admin/episodes/' + episode.id + '/upload', {})).status, 403));
  await test('Playback denied without entitlement', async () =>
    assert.equal((await a.request('/playback', { episodeId: episode.id })).status, 403));
  await test('CSRF token required for mutation', async () =>
    assert.equal(
      (await a.request('/access-requests', { movieId: movie.id }, { 'X-CSRF-Token': 'wrong' }))
        .status,
      403,
    ));
  await test('Untrusted Origin rejected', async () =>
    assert.equal(
      (
        await a.request(
          '/access-requests',
          { movieId: movie.id },
          { Origin: 'https://untrusted.example' },
        )
      ).status,
      403,
    ));
  let request: any;
  await test('Request created and duplicate prevented', async () => {
    request = await a.ok('/access-requests', { movieId: movie.id });
    assert.equal(request.status, 'PENDING');
    assert.equal((await a.request('/access-requests', { movieId: movie.id })).status, 400);
  });
  await test('Admin approval grants whole-movie entitlement', async () => {
    await admin.ok('/admin/access-requests/review', { ids: [request.id], approved: true, days: 7 });
    const detail = await a.ok('/movies/' + movie.id);
    assert.equal(detail.access, 'ACTIVE');
  });
  await test('Approved request cannot be reviewed twice', async () =>
    assert.equal(
      (
        await admin.request('/admin/access-requests/review', {
          ids: [request.id],
          approved: true,
          days: 7,
        })
      ).status,
      400,
    ));
  await test('Authorized playback session and watermark created', async () => {
    session = await a.ok('/playback', { episodeId: episode.id });
    assert.match(session.watermark, /^CN-/);
    assert.equal(session.userId, userA.id);
    assert.equal(session.demo, movie.demo);
  });
  await test('Whole-series entitlement covers a second episode with its own KID', async () => {
    const second = movie.episodes.find((e: any) => e.id !== episode.id);
    assert.ok(second);
    const secondKey = await db.drmKey.findFirstOrThrow({
      where: { asset: { episodeId: second.id } },
    });
    assert.notEqual(secondKey.kid, key.kid);
    const playback = await a.ok('/playback', { episodeId: second.id });
    const response = await a.request(
      '/drm/clearkey/license',
      {
        kids: [Buffer.from(secondKey.kid, 'hex').toString('base64url')],
      },
      { 'X-Playback-Session': playback.id },
    );
    assert.equal(response.status, 201);
    assert.equal(
      (
        await a.request(
          '/drm/clearkey/license',
          { kids: [kid] },
          { 'X-Playback-Session': playback.id },
        )
      ).status,
      403,
    );
    assert.equal((await a.request('/playback', { episodeId: episode.id })).status, 403);
    await a.ok('/playback/' + playback.id + '/close', {});
  });
  await test('Inactive playback cannot resume through media, license or heartbeat', async () => {
    const stale = await a.ok('/playback', { episodeId: episode.id });
    await db.playbackSession.update({
      where: { id: stale.id },
      data: { lastSeenAt: new Date(Date.now() - 91000) },
    });
    assert.equal(
      (
        await a.request('/media/' + stale.id + '/manifest.mpd', undefined, {
          'X-Media-Token': stale.mediaToken,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await a.request(
          '/drm/clearkey/license',
          { kids: [kid] },
          { 'X-Playback-Session': stale.id },
        )
      ).status,
      403,
    );
    assert.equal(
      (await a.request('/playback/' + stale.id + '/heartbeat', { position: 0, duration: 12 }))
        .status,
      403,
    );
    const fresh = await a.ok('/playback', { episodeId: episode.id });
    await a.ok('/playback/' + fresh.id + '/close', {});
  });
  await test('Manifest denied without media token', async () =>
    assert.equal((await a.request('/media/' + session.id + '/manifest.mpd')).status, 403));
  await test('Manifest contains CENC, no raw key', async () => {
    const r = await a.request('/media/' + session.id + '/manifest.mpd', undefined, {
      'X-Media-Token': session.mediaToken,
    });
    assert.equal(r.status, 200);
    assert.match(r.data.toString(), /ContentProtection/);
    assert.match(r.data.toString(), /cenc/);
  });
  await test('Media token bound to user session (IDOR)', async () =>
    assert.equal(
      (
        await b.request('/media/' + session.id + '/manifest.mpd', undefined, {
          'X-Media-Token': session.mediaToken,
        })
      ).status,
      403,
    ));
  await test('Encrypted segment protected and range response supported', async () => {
    assert.equal(
      (
        await anonymous.request('/media/' + session.id + '/v480_1.m4s', undefined, {
          'X-Media-Token': session.mediaToken,
        })
      ).status,
      401,
    );
    const r = await a.request('/media/' + session.id + '/v480_1.m4s', undefined, {
      'X-Media-Token': session.mediaToken,
      Range: 'bytes=0-127',
    });
    assert.equal(r.status, 206);
    assert.equal(r.data.length, 128);
  });
  await test('Expired signed media token denied', async () =>
    assert.equal(
      (
        await a.request('/media/' + session.id + '/v480_1.m4s', undefined, {
          'X-Media-Token': signMedia(session.id, Date.now() - 1000),
        })
      ).status,
      403,
    ));
  await test('License denied without ownership of playback session', async () =>
    assert.equal(
      (
        await b.request(
          '/drm/clearkey/license',
          { kids: [kid] },
          { 'X-Playback-Session': session.id },
        )
      ).status,
      403,
    ));
  await test('License rejects KID from another movie', async () =>
    assert.equal(
      (
        await a.request(
          '/drm/clearkey/license',
          { kids: [Buffer.from(otherKey.kid, 'hex').toString('base64url')] },
          { 'X-Playback-Session': session.id },
        )
      ).status,
      403,
    ));
  await test('License rejects mixed authorized and unauthorized KIDs', async () =>
    assert.equal(
      (
        await a.request(
          '/drm/clearkey/license',
          { kids: [kid, Buffer.from(otherKey.kid, 'hex').toString('base64url')] },
          { 'X-Playback-Session': session.id },
        )
      ).status,
      403,
    ));
  await test('Authorized ClearKey JWK returned without cache', async () => {
    const r = await a.request(
      '/drm/clearkey/license',
      { kids: [kid], type: 'temporary' },
      { 'X-Playback-Session': session.id },
    );
    assert.equal(r.status, 201);
    assert.equal(r.data.keys[0].kid, kid);
    assert.equal(r.data.keys[0].kty, 'oct');
    assert.equal(Buffer.from(r.data.keys[0].k, 'base64url').length, 16);
    assert.match(r.headers.get('cache-control')!, /no-store/);
  });
  await test('History persisted by authorized heartbeat', async () => {
    await a.ok('/playback/' + session.id + '/heartbeat', { position: 4, duration: 12 });
    const h = await a.ok('/history');
    assert.equal(h[0].position, 4);
  });
  await test('Watermark resolves to the correct account', async () => {
    const audit = await admin.ok('/admin/audit-logs?q=' + session.watermark);
    assert.equal(audit.sessions[0].user.id, undefined);
    assert.equal(audit.sessions[0].user.email, userA.email);
  });
  const right = await db.entitlement.findUniqueOrThrow({
    where: { userId_movieId: { userId: userA.id, movieId: movie.id } },
  });
  await test('Revocation denies new playback, license, media and refresh', async () => {
    await admin.ok('/admin/entitlements/' + right.id + '/revoke', {});
    assert.equal((await a.request('/playback', { episodeId: episode.id })).status, 403);
    assert.equal(
      (
        await a.request(
          '/drm/clearkey/license',
          { kids: [kid] },
          { 'X-Playback-Session': session.id },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await a.request('/media/' + session.id + '/manifest.mpd', undefined, {
          'X-Media-Token': session.mediaToken,
        })
      ).status,
      403,
    );
    assert.equal(
      (await a.request('/playback/' + session.id + '/heartbeat', { position: 5, duration: 12 }))
        .status,
      403,
    );
  });
  await test('Expired entitlement denied', async () => {
    await admin.ok('/admin/entitlements', { userId: userA.id, movieId: movie.id, days: 1 });
    await db.entitlement.update({
      where: { id: right.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await a.request('/playback', { episodeId: episode.id })).status, 403);
  });
  await test('One-use activation code is race-safe across two users', async () => {
    const code = await admin.ok('/admin/activation-codes', {
      movieId: movie.id,
      maxUses: 1,
      codeHours: 24,
      entitlementDays: 7,
    });
    const r = await Promise.all([
      a.request('/activation-codes/redeem', { code: code.code }),
      b.request('/activation-codes/redeem', { code: code.code }),
    ]);
    assert.equal(r.filter((x) => x.status === 201).length, 1);
    assert.equal(r.filter((x) => x.status === 400).length, 1);
    const row = await db.activationCode.findUniqueOrThrow({ where: { id: code.id } });
    assert.equal(row.uses, 1);
    assert.equal(await db.codeRedemption.count({ where: { codeId: code.id } }), 1);
  });
  await test('Same user cannot replay a multi-use activation code', async () => {
    const code = await admin.ok('/admin/activation-codes', {
      movieId: other.id,
      maxUses: 2,
      codeHours: 24,
      entitlementDays: 7,
    });
    await a.ok('/activation-codes/redeem', { code: code.code });
    const before = await db.entitlement.findUniqueOrThrow({
      where: { userId_movieId: { userId: userA.id, movieId: other.id } },
    });
    assert.equal((await a.request('/activation-codes/redeem', { code: code.code })).status, 400);
    const after = await db.entitlement.findUniqueOrThrow({ where: { id: before.id } });
    assert.ok(before.expiresAt && after.expiresAt);
    assert.equal(before.expiresAt.getTime(), after.expiresAt.getTime());
  });
  await test('Expired activation code denied', async () => {
    const code = await admin.ok('/admin/activation-codes', { movieId: movie.id });
    await db.activationCode.update({
      where: { id: code.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await b.request('/activation-codes/redeem', { code: code.code })).status, 400);
  });
  await test('Recipient-scoped code cannot be used by another account', async () => {
    const code = await admin.ok('/admin/activation-codes', {
      movieId: movie.id,
      targetUserId: userA.id,
    });
    assert.equal((await b.request('/activation-codes/redeem', { code: code.code })).status, 400);
  });
  await test('Disabled code denied; no raw code exposed by list endpoint', async () => {
    const code = await admin.ok('/admin/activation-codes', { movieId: movie.id });
    await admin.ok('/admin/activation-codes/' + code.id + '/disable', {});
    assert.equal((await b.request('/activation-codes/redeem', { code: code.code })).status, 400);
    const listing = await admin.ok('/admin/activation-codes');
    assert.ok(!JSON.stringify(listing).includes(code.code));
    assert.ok(!JSON.stringify(listing).includes('codeHash'));
  });
  await test('Favorites and notifications persisted', async () => {
    await a.ok('/favorites/' + movie.id, {});
    assert.equal((await a.ok('/movies/' + movie.id)).favorite, true);
    assert.ok((await a.ok('/notifications')).length > 0);
    await a.ok('/notifications/read', {});
    assert.ok((await a.ok('/notifications')).every((n: any) => n.readAt));
  });
  await test('Blocked account loses active sessions', async () => {
    await admin.ok('/admin/users/' + userB.id + '/block', { blocked: true });
    assert.equal((await b.request('/auth/me')).status, 401);
    await admin.ok('/admin/users/' + userB.id + '/block', { blocked: false });
  });
  await test('Unpublished video denied even with entitlement', async () => {
    await admin.ok('/admin/entitlements', { userId: userA.id, movieId: movie.id, days: 1 });
    await admin.ok('/admin/movies/' + movie.id + '/publish', { published: false });
    try {
      assert.equal((await a.request('/playback', { episodeId: episode.id })).status, 403);
    } finally {
      await admin.ok('/admin/movies/' + movie.id + '/publish', { published: true });
    }
  });
  await test('Raw DRM keys excluded from administration metadata', async () => {
    const drm = await admin.ok('/admin/drm');
    const s = JSON.stringify(drm);
    assert.ok(!s.includes('encryptedKey'));
    assert.ok(!s.includes('totpSecret'));
    assert.ok(!s.includes('passwordHash'));
  });
  await test('Private source files have no public endpoint', async () => {
    const r = await anonymous.request('/sources/' + episode.id + '/source.mp4');
    assert.equal(r.status, 404);
  });
  await test('Logout invalidates the authentication session', async () => {
    await a.ok('/auth/logout', {});
    assert.equal((await a.request('/auth/me')).status, 401);
  });
  await mkdir('docs/evidence', { recursive: true });
  await writeFile(
    'docs/evidence/integration.json',
    JSON.stringify(
      { executedAt: new Date(), database: 'PostgreSQL 17.7', tests: results },
      null,
      2,
    ),
  );
  console.log(`${results.length} integration/security checks passed.`);
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
