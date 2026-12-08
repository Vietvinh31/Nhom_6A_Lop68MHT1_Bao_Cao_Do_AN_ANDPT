import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { authenticator } from 'otplib';
import { db } from '../packages/database/client';
import { unseal } from '../packages/config/security';
import { getObject } from '../packages/config/storage';
import { adminClient, Client } from './helpers';
const results: { name: string; passed: boolean }[] = [];
async function test(name: string, fn: () => Promise<void>) {
  await fn();
  results.push({ name, passed: true });
  console.log('PASS ' + name);
}
async function waitRow(
  kind: 'fingerprintRecord' | 'tracingInvestigation' | 'watermarkRecord',
  id: string,
) {
  for (let i = 0; i < 180; i++) {
    const r = await (db[kind] as any).findUnique({ where: { id } });
    if (['READY', 'ANALYZED', 'COMPLETED'].includes(r.status)) return r;
    if (r.status === 'FAILED') throw new Error(r.error);
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Worker timed out');
}
async function main() {
  const admin = await adminClient(),
    a = new Client(),
    b = new Client();
  const suffix = randomBytes(5).toString('hex'),
    password = randomBytes(16).toString('hex');
  const user = (
    await a.ok('/auth/register', {
      email: `security-${suffix}@example.test`,
      name: 'Advanced Security Test',
      password,
    })
  ).user;
  await a.ok('/auth/login', { email: user.email, password });
  const movie = (await admin.ok('/admin/movies')).find(
    (m: any) => m.slug === 'hanh-trinh-binh-minh',
  );
  const episode = movie.episodes[0];
  await admin.ok('/admin/entitlements', { userId: user.id, movieId: movie.id, days: 1 });
  await test('Security Center endpoints default deny USER and anonymous', async () => {
    for (const route of ['identity', 'assessment', 'tracing', 'watermarks', 'monitoring']) {
      assert.equal((await a.request('/admin/security/' + route)).status, 403);
      assert.equal((await b.request('/admin/security/' + route)).status, 401);
    }
  });
  await test('Role escalation requires enrolled MFA; cannot change own role', async () => {
    assert.equal(
      (await admin.request('/admin/security/roles/' + user.id, { role: 'ADMIN' })).status,
      400,
    );
    const me = await admin.ok('/auth/me');
    assert.equal(
      (await admin.request('/admin/security/roles/' + me.user.id, { role: 'USER' })).status,
      400,
    );
  });
  await test('Device metadata excludes tokens, secrets and passwords', async () => {
    const identity = await admin.ok('/admin/security/identity');
    const text = JSON.stringify(identity);
    for (const k of ['tokenHash', 'totpSecret', 'passwordHash', 'encryptedKey', 'csrf'])
      assert.ok(!text.includes(k));
    assert.ok(identity.devices.some((d: any) => d.user.id === user.id));
  });
  await test('Runtime concurrency policy rejects excess streams', async () => {
    const previous = await db.securityPolicy.findUniqueOrThrow({ where: { id: 'default' } });
    await admin.ok('/admin/security/policy', { maxPlaybackSessions: 1, watermarkOpacity: 0.45 });
    try {
      const p = await a.ok('/playback', { episodeId: episode.id });
      assert.equal(p.watermarkOpacity, 0.45);
      assert.equal((await a.request('/playback', { episodeId: episode.id })).status, 403);
      await a.ok('/playback/' + p.id + '/close', {});
    } finally {
      await admin.ok('/admin/security/policy', {
        maxPlaybackSessions: previous.maxPlaybackSessions,
        watermarkOpacity: previous.watermarkOpacity,
      });
    }
  });
  await test('Media anti-hotlink rejects cross-site fetch metadata', async () => {
    const p = await a.ok('/playback', { episodeId: episode.id });
    assert.equal(
      (
        await a.request('/media/' + p.id + '/manifest.mpd', undefined, {
          'X-Media-Token': p.mediaToken,
          'Sec-Fetch-Site': 'cross-site',
        })
      ).status,
      403,
    );
    await a.ok('/playback/' + p.id + '/close', {});
  });
  await test('Admin revoking a login session also denies its active playback', async () => {
    const p = await a.ok('/playback', { episodeId: episode.id });
    const sessions = await a.ok('/auth/sessions');
    await admin.ok('/admin/security/sessions/' + sessions[0].id + '/revoke', {});
    assert.equal((await a.request('/auth/me')).status, 401);
    await a.ok('/auth/login', { email: user.email, password });
    assert.equal(
      (
        await a.request('/media/' + p.id + '/manifest.mpd', undefined, {
          'X-Media-Token': p.mediaToken,
        })
      ).status,
      403,
    );
  });
  await test('User cannot revoke a device owned by another account', async () => {
    const identity = await admin.ok('/admin/security/identity');
    const foreign = identity.devices.find((d: any) => d.user.id !== user.id);
    assert.ok(foreign);
    assert.equal((await a.request('/auth/devices/revoke', { id: foreign.id })).status, 400);
  });
  await test('Admin device revoke invalidates matching authentication session', async () => {
    const devices = await a.ok('/auth/devices');
    await admin.ok('/admin/security/devices/' + devices[0].id + '/revoke', {});
    assert.equal((await a.request('/auth/me')).status, 401);
    assert.equal((await a.request('/auth/login', { email: user.email, password })).status, 401);
    a.deviceCookie = '';
    await a.ok('/auth/login', { email: user.email, password });
  });
  const report = {
    title: 'Actual advanced security assertion report',
    tool: 'Integration',
    scope: 'COMNGON_LOCAL',
    executedAt: new Date(Date.now() - 1000).toISOString(),
    results: [
      {
        key: 'sanitizer:' + suffix,
        title: 'Stored evidence removes known secret patterns',
        module: 'WEB',
        status: 'PASS',
        evidence: 'password=never-store-me cn_session=secret-session alice@example.test 127.0.0.1',
      },
    ],
    vulnerabilities: [],
  };
  await test('Assessment import redacts secrets and prevents exact duplicate reports', async () => {
    await admin.ok('/admin/security/assessment/import', report);
    assert.equal((await admin.request('/admin/security/assessment/import', report)).status, 409);
    const data = await admin.ok('/admin/security/assessment');
    const r = data.results.find((r: any) => r.testCase.key === 'sanitizer:' + suffix);
    assert.ok(r);
    for (const secret of ['never-store-me', 'secret-session', 'alice@example.test', '127.0.0.1'])
      assert.ok(!r.evidence.includes(secret));
  });
  await test('Assessment rejects foreign scope and future execution time', async () => {
    assert.equal(
      (
        await admin.request('/admin/security/assessment/import', {
          ...report,
          scope: 'PUBLIC_INTERNET',
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await admin.request('/admin/security/assessment/import', {
          ...report,
          executedAt: new Date(Date.now() + 3600000).toISOString(),
        })
      ).status,
      400,
    );
  });
  await test('MFA enrollment verifies password and requires valid OTP', async () => {
    assert.equal((await a.request('/auth/mfa/enroll', { password: 'wrong-password' })).status, 400);
    const enrolled = await a.ok('/auth/mfa/enroll', { password });
    assert.ok(enrolled.qr.startsWith('data:image/png'));
    assert.equal((await a.request('/auth/mfa/confirm', { code: '000000' })).status, 400);
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    await a.ok('/auth/mfa/confirm', {
      code: authenticator.generate(unseal(row.totpPendingSecret!)),
    });
  });
  await test('MFA-enabled USER cannot bypass pending MFA to access media/catalog', async () => {
    const pending = new Client();
    const login = await pending.ok('/auth/login', { email: user.email, password });
    assert.equal(login.mfaRequired, true);
    assert.equal((await pending.request('/playback', { episodeId: episode.id })).status, 403);
    assert.equal((await pending.request('/movies')).status, 403);
    await pending.ok('/auth/logout', {});
  });
  await test('Enrolled account can be promoted and demoted; sessions revoked', async () => {
    await admin.ok('/admin/security/roles/' + user.id, { role: 'ADMIN' });
    assert.equal((await a.request('/auth/me')).status, 401);
    await admin.ok('/admin/security/roles/' + user.id, { role: 'USER' });
  });
  // Fresh recipient avoids reusing TOTP steps in the long-running media tests.
  const recipient = (
    await b.ok('/auth/register', {
      email: `recipient-${suffix}@example.test`,
      name: 'Research Recipient',
      password,
    })
  ).user;
  await b.ok('/auth/login', { email: recipient.email, password });
  await admin.ok('/admin/entitlements', { userId: recipient.id, movieId: movie.id, days: 1 });
  let fingerprint: any;
  await test('Demo fingerprint job embeds code before CENC and measures compression/resize/crop', async () => {
    const job = await admin.ok('/admin/security/fingerprints', {
      userId: recipient.id,
      episodeId: episode.id,
    });
    fingerprint = await waitRow('fingerprintRecord', job.id);
    assert.ok(fingerprint.metrics.noKeyRejected);
    assert.ok(fingerprint.metrics.correctKeyDecoded);
    assert.ok(fingerprint.metrics.trials.some((t: any) => t.identified));
    assert.equal(fingerprint.metrics.trials.length, 4);
  });
  await test('Recipient playback uses variant KID and rejects original asset KID', async () => {
    const p = await b.ok('/playback', { episodeId: episode.id });
    assert.equal(p.fingerprintId, fingerprint.id);
    const key = await db.drmKey.findFirstOrThrow({ where: { asset: { episodeId: episode.id } } });
    assert.equal(
      (
        await b.request(
          '/drm/clearkey/license',
          { kids: [Buffer.from(key.kid, 'hex').toString('base64url')] },
          { 'X-Playback-Session': p.id },
        )
      ).status,
      403,
    );
    const license = await b.ok(
      '/drm/clearkey/license',
      { kids: [Buffer.from(fingerprint.kid, 'hex').toString('base64url')] },
      { 'X-Playback-Session': p.id },
    );
    assert.equal(license.keys.length, 1);
    const manifest = await b.request('/media/' + p.id + '/manifest.mpd', undefined, {
      'X-Media-Token': p.mediaToken,
    });
    assert.equal(manifest.status, 200);
    await b.ok('/playback/' + p.id + '/close', {});
  });
  await test('Other recipients cannot access a personalized fingerprint license', async () => {
    const c = new Client();
    const u = (
      await c.ok('/auth/register', {
        email: `outsider-${suffix}@example.test`,
        name: 'Other Recipient',
        password,
      })
    ).user;
    await c.ok('/auth/login', { email: u.email, password });
    await admin.ok('/admin/entitlements', { userId: u.id, movieId: movie.id, days: 1 });
    const p = await c.ok('/playback', { episodeId: episode.id });
    assert.equal(p.fingerprintId, null);
    assert.equal(
      (
        await c.request(
          '/drm/clearkey/license',
          { kids: [Buffer.from(fingerprint.kid, 'hex').toString('base64url')] },
          { 'X-Playback-Session': p.id },
        )
      ).status,
      403,
    );
    await c.ok('/playback/' + p.id + '/close', {});
  });
  await test('Tracing upload extracts recipient code and records non-conclusive match', async () => {
    const i = await admin.ok('/admin/security/investigations', {
      title: 'Controlled local evidence ' + suffix,
      notes: 'Bản sao thí nghiệm nội bộ, không phải vụ rò rỉ thực tế.',
    });
    const form = new FormData();
    form.append(
      'video',
      new Blob([await getObject(`research/${fingerprint.id}/sample.mp4`)], { type: 'video/mp4' }),
      'sample.mp4',
    );
    const r = await fetch(
      'http://127.0.0.1:4000/api/v1/admin/security/investigations/' + i.id + '/upload',
      {
        method: 'POST',
        headers: { Origin: admin.origin, Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf },
        body: form,
      },
    );
    assert.equal(r.status, 201);
    const result = await waitRow('tracingInvestigation', i.id);
    assert.equal(result.fingerprintId, fingerprint.id);
    assert.equal(result.extractedCode, fingerprint.code);
    assert.ok(result.result.conclusion.includes('chứng cứ bổ sung'));
  });
  await test('Unmarked evidence does not accuse an arbitrary recipient', async () => {
    const i = await admin.ok('/admin/security/investigations', {
      title: 'Unmarked control ' + suffix,
    });
    const form = new FormData();
    form.append(
      'video',
      new Blob([await readFile('.runtime/demo/comngon-12s.mp4')], { type: 'video/mp4' }),
      'control.mp4',
    );
    const r = await fetch(
      'http://127.0.0.1:4000/api/v1/admin/security/investigations/' + i.id + '/upload',
      {
        method: 'POST',
        headers: { Origin: admin.origin, Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf },
        body: form,
      },
    );
    assert.equal(r.status, 201);
    const result = await waitRow('tracingInvestigation', i.id);
    assert.equal(result.fingerprintId, null);
    assert.equal(result.result.match, false);
  });
  await test('Watermark owner lab records PSNR SSIM and all robustness trials', async () => {
    const w = await admin.ok('/admin/security/watermarks', {
      owner: 'ComNgon controlled experiment',
    });
    const row = await waitRow('watermarkRecord', w.id);
    assert.ok(row.metrics.baseline.psnrDb > 20);
    assert.ok(row.metrics.baseline.ssim > 0 && row.metrics.baseline.ssim <= 1);
    assert.equal(row.metrics.trials.length, 4);
    assert.ok(row.metrics.trials.every((r: any) => typeof r.identified === 'boolean'));
    await writeFile('docs/evidence/watermark-research.json', JSON.stringify(row.metrics, null, 2));
  });
  await test('Content Tracing never exposes variant keys or source paths', async () => {
    const text = JSON.stringify(await admin.ok('/admin/security/tracing'));
    for (const s of [
      'encryptedKey',
      fingerprint.encryptedKey,
      'sourcePath',
      unseal(fingerprint.encryptedKey),
    ])
      assert.ok(!text.includes(s));
  });
  await test('Fingerprint revocation invalidates active variant playback', async () => {
    const p = await b.ok('/playback', { episodeId: episode.id });
    await admin.ok('/admin/security/fingerprints/' + fingerprint.id + '/revoke', {});
    assert.equal(
      (
        await b.request('/media/' + p.id + '/manifest.mpd', undefined, {
          'X-Media-Token': p.mediaToken,
        })
      ).status,
      403,
    );
  });
  await writeFile(
    'docs/evidence/fingerprint-research.json',
    JSON.stringify(fingerprint.metrics, null, 2),
  );
  await writeFile(
    'docs/evidence/advanced-security.json',
    JSON.stringify({ executedAt: new Date(), tests: results }, null, 2),
  );
  console.log(`${results.length} advanced security checks passed.`);
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
