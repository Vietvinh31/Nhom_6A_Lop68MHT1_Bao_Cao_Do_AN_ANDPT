import 'dotenv/config';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { adminClient } from '../tests/helpers';
import { redactEvidence } from '../apps/api/src/security-events';
async function main() {
  const [format, path, ...flags] = process.argv.slice(2);
  if (!format || !path)
    throw new Error(
      'Usage: tsx scripts/import-security-report.ts integration|playwright|jest|audit|zap|normalized path [--import]',
    );
  const input = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
  const key = (title: string) => createHash('sha256').update(title).digest('hex').slice(0, 24);
  const moduleOf = (title: string) =>
    /upload/i.test(title)
      ? 'UPLOAD'
      : /license|key|KID|manifest|segment|playback|DRM/i.test(title)
        ? 'DRM'
        : /code|activation|entitlement|approval|request|replay/i.test(title)
          ? 'ACCESS'
          : /session|MFA|login|account|role/i.test(title)
            ? 'IAM'
            : 'WEB';
  const report: any = {
    title: 'ComNgon · ' + format,
    tool: 'Integration',
    scope: 'COMNGON_LOCAL',
    executedAt:
      input.executedAt ||
      input.stats?.startTime ||
      (input.startTime ? new Date(input.startTime).toISOString() : new Date().toISOString()),
    results: [],
    vulnerabilities: [],
  };
  if (format === 'integration')
    report.results = input.tests.map((t: any) => ({
      key: 'integration:' + key(t.name),
      title: t.name,
      module: moduleOf(t.name),
      status: t.passed ? 'PASS' : 'FAIL',
      evidence:
        'Kết quả assertion trên API ComNgon local; báo cáo gốc được lưu trong docs/evidence.',
    }));
  else if (format === 'playwright') {
    report.tool = 'Playwright';
    const walk = (suite: any) => {
      for (const spec of suite.specs || [])
        for (const test of spec.tests || [])
          report.results.push({
            key: 'playwright:' + key(spec.title),
            title: spec.title.slice(0, 200),
            module: moduleOf(spec.title),
            status:
              test.status === 'expected' ? 'PASS' : test.status === 'skipped' ? 'SKIPPED' : 'FAIL',
            evidence: redactEvidence(
              'Chromium local · ' + (test.results?.at(-1)?.status || test.status),
            ),
          });
      for (const s of suite.suites || []) walk(s);
    };
    walk(input);
  } else if (format === 'audit') {
    report.tool = 'Dependency Audit';
    const totals = input.metadata?.vulnerabilities || input.vulnerabilities;
    report.results = [
      {
        key: 'dependency:production',
        title: 'Production dependency audit',
        module: 'DEPENDENCY',
        status: totals.total === 0 ? 'PASS' : 'FAIL',
        evidence: JSON.stringify(totals),
      },
    ];
    for (const [name, v] of Object.entries(input.vulnerabilities || {}) as any[])
      if (v && typeof v === 'object' && v.severity) {
        report.vulnerabilities.push({
          title: ('Dependency ' + name).slice(0, 200),
          module: 'DEPENDENCY',
          severity: v.severity === 'moderate' ? 'MEDIUM' : v.severity.toUpperCase(),
          description:
            'Advisory từ npm audit. Xem bản vá và khả năng khai thác trong ngữ cảnh hệ thống.',
          evidence: redactEvidence(JSON.stringify(v.via).slice(0, 3500)),
          remediation: 'Cập nhật phiên bản đã sửa và kiểm thử hồi quy.',
        });
      }
  } else if (format === 'zap') {
    report.tool = 'OWASP ZAP';
    report.title = 'ComNgon · ZAP import (không chạy scanner)';
    const sites = input.site || [];
    if (
      !sites.length ||
      sites.some((s: any) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(s['@name']))
    )
      throw new Error('Only explicit localhost ComNgon ZAP reports are supported.');
    for (const site of sites)
      for (const a of site.alerts || []) {
        const risk = Number(a.riskcode);
        if (risk < 1) continue;
        report.vulnerabilities.push({
          title: String(a.alert || a.name).slice(0, 200),
          module: 'WEB',
          severity: ['LOW', 'LOW', 'MEDIUM', 'HIGH'][risk] || 'HIGH',
          description: redactEvidence(
            String(a.desc || '')
              .replace(/<[^>]*>/g, '')
              .slice(0, 4000),
          ),
          evidence:
            'ZAP plugin ' +
            a.pluginid +
            '; ' +
            (a.instances?.length || 0) +
            ' occurrence(s); request/response bodies intentionally omitted.',
          remediation: redactEvidence(
            String(a.solution || '')
              .replace(/<[^>]*>/g, '')
              .slice(0, 4000),
          ),
        });
      }
    report.results = [
      {
        key: 'zap:baseline',
        title: 'OWASP ZAP imported baseline',
        module: 'WEB',
        status: report.vulnerabilities.length ? 'FAIL' : 'PASS',
        evidence: 'Only sanitized alert summaries; import does not execute scans.',
      },
    ];
  } else if (format === 'jest') {
    report.tool = 'Jest';
    report.results = input.testResults.flatMap((suite: any) =>
      suite.assertionResults.map((r: any) => ({
        key: 'jest:' + key(r.fullName),
        title: r.fullName.slice(0, 200),
        module: moduleOf(r.fullName),
        status: r.status === 'passed' ? 'PASS' : r.status === 'pending' ? 'SKIPPED' : 'FAIL',
        evidence: 'Jest assertion result: ' + r.status,
      })),
    );
  } else if (format === 'normalized') Object.assign(report, input);
  else throw new Error('Unsupported format');
  await mkdir('docs/evidence/reports', { recursive: true });
  const output = join(
    'docs/evidence/reports',
    basename(path).replace(/\.json$/, '') + '.normalized.json',
  );
  await writeFile(output, JSON.stringify(report, null, 2));
  console.log('Normalized report: ' + output);
  if (flags.includes('--import')) {
    const admin = await adminClient();
    await admin.ok('/admin/security/assessment/import', report);
    console.log('Imported actual report into Security Center.');
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
