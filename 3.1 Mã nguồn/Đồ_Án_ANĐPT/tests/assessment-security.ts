import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { db } from '../packages/database/client';
import { adminClient, Client } from './helpers';
const tests: { name: string; passed: boolean }[] = [];
async function check(name: string, fn: () => Promise<void>) {
  await fn();
  tests.push({ name, passed: true });
  console.log('PASS ' + name);
}
async function main() {
  const admin = await adminClient(),
    anonymous = new Client();
  const suffix = randomBytes(6).toString('hex');
  const reports: string[] = [];
  try {
    await check('SQL metacharacters in catalog search are treated as literal input', async () => {
      const r = await anonymous.request(
        '/movies?q=' + encodeURIComponent("' OR 1=1; DROP TABLE User; --"),
      );
      assert.equal(r.status, 200);
      assert.equal(r.data.total, 0);
      assert.ok((await db.user.count()) > 0);
    });
    await check(
      'Investigation upload rejects wrong media signature and unauthenticated callers',
      async () => {
        const i = await admin.ok('/admin/security/investigations', {
          title: 'Controlled invalid upload ' + suffix,
        });
        const form = new FormData();
        form.append(
          'video',
          new Blob(['<script>alert(1)</script>'], { type: 'video/mp4' }),
          'evil.mp4',
        );
        const endpoint =
          'http://127.0.0.1:4000/api/v1/admin/security/investigations/' + i.id + '/upload';
        const bad = await fetch(endpoint, {
          method: 'POST',
          headers: { Origin: admin.origin, Cookie: admin.cookie, 'X-CSRF-Token': admin.csrf },
          body: form,
        });
        assert.equal(bad.status, 400);
        const denied = await fetch(endpoint, {
          method: 'POST',
          headers: { Origin: admin.origin },
          body: form,
        });
        assert.equal(denied.status, 401);
        await admin.ok('/admin/security/investigations/' + i.id + '/close', {
          notes: 'Kiểm thử từ chối file sai định dạng thành công; không có mẫu video được lưu.',
        });
      },
    );
    const base = {
      title: 'CONTROLLED FIXTURE - removed after tests ' + suffix,
      tool: 'Integration',
      scope: 'COMNGON_LOCAL',
      executedAt: new Date(Date.now() - 10000).toISOString(),
      results: [],
      vulnerabilities: [
        {
          title: 'CONTROLLED lifecycle fixture, not a discovered vulnerability',
          module: 'WEB',
          severity: 'LOW',
          description: 'Isolated test of workflow rules; removed after assertions.',
          evidence: 'Synthetic workflow fixture only',
          remediation: '',
        },
      ],
    };
    const first = await admin.ok('/admin/security/assessment/import', base);
    reports.push(first.id);
    const finding = await db.vulnerabilityReport.findFirstOrThrow({
      where: { reportId: first.id },
    });
    await check('FIXED requires valid newer PASS evidence and remediation', async () => {
      assert.equal(
        (
          await admin.request('/admin/security/vulnerabilities/' + finding.id, {
            status: 'FIXED',
            remediation: 'test',
          })
        ).status,
        400,
      );
    });
    const newer = await admin.ok('/admin/security/assessment/import', {
      ...base,
      title: 'CONTROLLED retest ' + suffix,
      executedAt: new Date().toISOString(),
      results: [
        {
          key: 'retest:' + suffix,
          title: 'Controlled lifecycle assertion',
          module: 'WEB',
          status: 'PASS',
          evidence: 'Test fixture',
        },
      ],
      vulnerabilities: [],
    });
    reports.push(newer.id);
    const retest = await db.securityTestResult.findFirstOrThrow({ where: { reportId: newer.id } });
    await check('Finding can progress to IN_PROGRESS and FIXED with linked retest', async () => {
      await admin.ok('/admin/security/vulnerabilities/' + finding.id, {
        status: 'IN_PROGRESS',
        remediation: 'Controlled fixture',
      });
      await admin.ok('/admin/security/vulnerabilities/' + finding.id, {
        status: 'FIXED',
        remediation: 'Controlled rule verification',
        retestResultId: retest.id,
      });
      const row = await db.vulnerabilityReport.findUniqueOrThrow({ where: { id: finding.id } });
      assert.equal(row.status, 'FIXED');
      assert.equal(row.retestResultId, retest.id);
    });
    await check('Unknown severity and oversized report fields are rejected', async () => {
      assert.equal(
        (
          await admin.request('/admin/security/assessment/import', {
            ...base,
            vulnerabilities: [{ ...base.vulnerabilities[0], severity: 'NONE' }],
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await admin.request('/admin/security/assessment/import', {
            ...base,
            title: 'x'.repeat(121),
          })
        ).status,
        400,
      );
    });
    await check(
      'Repeated invalid logins produce a security signal without storing credentials',
      async () => {
        for (let n = 0; n < 5; n++)
          assert.equal(
            (
              await anonymous.request('/auth/login', {
                email: `not-found-${suffix}@example.test`,
                password: 'not-a-real-password',
              })
            ).status,
            401,
          );
        const event = await db.securityEvent.findFirst({
          where: { kind: 'LOGIN_BURST' },
          orderBy: { createdAt: 'desc' },
        });
        assert.ok(event);
        const text = JSON.stringify(event);
        assert.ok(!text.includes('not-a-real-password'));
        assert.ok(!text.includes(suffix));
      },
    );
  } finally {
    // Delete only rows created by this workflow fixture, so the UI never presents them as scanned findings.
    await db.vulnerabilityReport.deleteMany({ where: { reportId: { in: reports } } });
    await db.securityTestResult.deleteMany({ where: { reportId: { in: reports } } });
    await db.securityReport.deleteMany({ where: { id: { in: reports } } });
    await db.securityTestCase.deleteMany({ where: { key: 'retest:' + suffix } });
  }
  await writeFile(
    'docs/evidence/assessment-security.json',
    JSON.stringify({ executedAt: new Date(), tests }, null, 2),
  );
  console.log(`${tests.length} assessment hardening checks passed.`);
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
