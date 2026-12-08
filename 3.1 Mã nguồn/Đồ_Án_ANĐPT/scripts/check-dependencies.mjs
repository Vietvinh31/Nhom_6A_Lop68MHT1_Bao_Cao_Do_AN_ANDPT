import { readFileSync, existsSync } from 'node:fs';

// npm audit checks the lockfile. Also check actual installed package manifests
// so stale node_modules metadata cannot make a patched lock look installed.
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const mismatches = [];
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path.startsWith('node_modules/') || entry.link) continue;
  const manifest = path + '/package.json';
  if (!existsSync(manifest)) continue; // Optional packages for other platforms.
  const installed = JSON.parse(readFileSync(manifest, 'utf8'));
  if (installed.version !== entry.version) {
    mismatches.push(`${path}: installed ${installed.version}, locked ${entry.version}`);
  }
}
if (mismatches.length) {
  console.error(mismatches.join('\n'));
  throw new Error(
    'Installed dependencies differ from package-lock.json. Stop services and run npm ci, then generate Prisma.',
  );
}
console.log('Installed package versions match package-lock.json.');
