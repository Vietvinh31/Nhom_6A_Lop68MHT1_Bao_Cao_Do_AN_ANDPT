import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('.runtime', { recursive: true });
if (!existsSync('.env')) {
  let env = readFileSync('.env.example', 'utf8');
  const password = randomBytes(20).toString('hex');
  env = env
    .replaceAll('CHANGE_ME', password)
    .replace('GENERATE_64_HEX_CHARACTERS', randomBytes(32).toString('hex'))
    .replace('GENERATE_64_HEX_CHARACTERS', randomBytes(32).toString('hex'));
  env = env.replaceAll('GENERATE_STRONG_PASSWORD', () => randomBytes(18).toString('base64url'));
  const { authenticator } = await import('otplib');
  env = env.replace('GENERATE_BASE32_SECRET', authenticator.generateSecret());
  writeFileSync('.env', env, { mode: 0o600 });
  console.log('Created .env with unique secrets. Demo credentials are in this ignored file.');
} else console.log('Preserved existing .env');
