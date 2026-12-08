import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Run against the already-started local project. No seed, credential reset or
// production deployment is performed by this runner.
const temp = resolve('.runtime/tmp');
await mkdir(temp, { recursive: true });
for (const name of ['TEMP', 'TMP', 'TMPDIR']) process.env[name] = temp;
process.env.npm_config_cache = resolve('.runtime/npm-cache');
for (const url of [
  'http://localhost:4000/api/v1/health',
  'http://localhost:4001',
  'http://localhost:3000',
  'http://localhost:3001',
]) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch(() => null);
  if (!response?.ok)
    throw new Error(`Start START_COMNGON.cmd before testing: ${url} is unavailable.`);
}
const tsx = 'node_modules/tsx/dist/cli.mjs';
const steps = [
  ['migration', ['scripts/check-migration.mjs']],
  ['integration', [tsx, 'tests/integration.ts']],
  ['advanced-security', [tsx, 'tests/advanced-security.ts']],
  ['assessment-security', [tsx, 'tests/assessment-security.ts']],
  ['demo-usability', [tsx, 'tests/demo-usability.ts']],
  ['permanent-activation', [tsx, 'tests/permanent-activation.ts']],
  ['upload-streaming', [tsx, 'tests/upload-streaming.ts']],
  ['drm-proof', [tsx, 'scripts/drm-proof.ts']],
  [
    'normalize-evidence',
    [
      tsx,
      'scripts/import-security-report.ts',
      'integration',
      'docs/evidence/advanced-security.json',
    ],
  ],
  ['browser', ['node_modules/@playwright/test/cli.js', 'test']],
];
const report = {
  startedAt: new Date().toISOString(),
  status: 'running',
  results: [],
  passed: false,
  completedAt: null,
};
await mkdir('docs/evidence', { recursive: true });
for (const [name, args] of steps) {
  console.log(`\nRunning ${name}`);
  const started = Date.now();
  const code = await new Promise((done) => {
    const child = spawn(process.execPath, args, {
      stdio: 'inherit',
      shell: false,
      windowsHide: true,
    });
    child.on('error', () => done(1));
    child.on('exit', (exitCode) => done(exitCode ?? 1));
  });
  report.results.push({
    name,
    passed: code === 0,
    seconds: Math.round((Date.now() - started) / 1000),
  });
  report.passed =
    report.results.length === steps.length && report.results.every((step) => step.passed);
  if (code !== 0 || report.passed) {
    report.status = report.passed ? 'passed' : 'failed';
    report.completedAt = new Date().toISOString();
  }
  await writeFile('docs/evidence/full-suite.json', JSON.stringify(report, null, 2));
  if (code !== 0) {
    process.exitCode = 1;
    break;
  }
}
console.log(
  report.passed
    ? 'All local suites passed.'
    : 'A suite failed; see docs/evidence/full-suite.json and the output above.',
);
