import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

// PostgreSQL's Windows binaries need an ASCII path. SUBST is an alias to this
// same project directory, not a second storage location or a copied workspace.
export async function runThroughLocalAlias() {
  if (process.platform !== 'win32' || !/[^\x00-\x7F]/.test(process.cwd())) return false;
  const drive = [...'ZYXWVUTSRQPONMLKJIHGFE'].find((letter) => !existsSync(letter + ':\\'));
  if (!drive) throw new Error('No free drive letter for the local PostgreSQL path alias.');
  const alias = drive + ':';
  const mapped = spawnSync('subst.exe', [alias, process.cwd()], {
    windowsHide: true,
    shell: false,
  });
  if (mapped.status !== 0) throw new Error('Unable to create the project path alias.');
  mkdirSync(resolve('.runtime/tmp'), { recursive: true });
  const child = spawn(
    process.execPath,
    ['--preserve-symlinks', '--preserve-symlinks-main', alias + '\\scripts\\postgres.mjs'],
    {
      cwd: alias + '\\',
      stdio: 'inherit',
      windowsHide: true,
      shell: false,
      env: { ...process.env, TEMP: alias + '\\.runtime\\tmp', TMP: alias + '\\.runtime\\tmp' },
    },
  );
  await new Promise((resolveExit, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => {
      process.exitCode = code || 0;
      resolveExit();
    });
  }).finally(() => spawnSync('subst.exe', [alias, '/D'], { windowsHide: true, shell: false }));
  return true;
}
