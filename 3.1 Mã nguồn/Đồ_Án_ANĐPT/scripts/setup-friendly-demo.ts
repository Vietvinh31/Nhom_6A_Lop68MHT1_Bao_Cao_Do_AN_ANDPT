import 'dotenv/config';
import { readFile, writeFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { db } from '../packages/database/client';
import { seal } from '../packages/config/security';
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Local demo only');
  let env = await readFile('.env', 'utf8');
  for (const [key, value] of Object.entries({
    DEMO_SIMPLE_LOGIN: 'true',
    SEED_USER_PASSWORD: '123456',
    SEED_ADMIN_PASSWORD: '123456',
  })) {
    const re = new RegExp('^' + key + '=.*$', 'm');
    env = re.test(env) ? env.replace(re, key + '=' + value) : env + '\n' + key + '=' + value + '\n';
  }
  const passwordHash = await bcrypt.hash('123456', 12);
  await db.$transaction(async (tx) => {
    for (const role of ['USER', 'ADMIN']) {
      const user = await tx.user.update({
        where: { email: process.env[`SEED_${role}_EMAIL`]! },
        data: {
          passwordHash,
          blocked: false,
          totpSecret: null,
          totpPendingSecret: role === 'ADMIN' ? seal(process.env.SEED_ADMIN_TOTP!) : null,
          totpLastStep: 0,
        },
      });
      await tx.userSession.updateMany({
        where: { userId: user.id },
        data: { revokedAt: new Date() },
      });
      await tx.playbackSession.updateMany({
        where: { userId: user.id },
        data: { revokedAt: new Date() },
      });
      await tx.userDevice.updateMany({ where: { userId: user.id }, data: { revokedAt: null } });
    }
  });
  await writeFile('.env', env);
  console.log(
    'Local demo accounts updated. Admin uses password login. Restart API to reload environment.',
  );
}
main().finally(() => db.$disconnect());
