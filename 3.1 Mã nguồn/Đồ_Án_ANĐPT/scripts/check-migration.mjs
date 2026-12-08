import 'dotenv/config';
import pg from 'pg';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const url = new URL(process.env.DATABASE_URL);
const database = 'comngon_migration_' + Date.now();
const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
await client.query(`CREATE DATABASE "${database}"`);
try {
  url.pathname = '/' + database;
  const result = spawnSync(
    process.execPath,
    [
      'node_modules/prisma/build/index.js',
      'migrate',
      'deploy',
      '--schema',
      'packages/database/schema.prisma',
    ],
    { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: 'inherit', windowsHide: true },
  );
  if (result.status !== 0) throw new Error('Migration failed');
  const check = new pg.Client({ connectionString: url.toString() });
  await check.connect();
  const data = await check.query(
    "SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema='public' AND table_name <> '_prisma_migrations'",
  );
  await check.end();
  if (data.rows[0].count !== 32) throw new Error('Unexpected schema table count');
  mkdirSync('docs/evidence', { recursive: true });
  writeFileSync(
    'docs/evidence/migration.json',
    JSON.stringify(
      { executedAt: new Date(), freshDatabase: true, tables: data.rows[0].count, result: 'PASS' },
      null,
      2,
    ),
  );
  console.log('Fresh database migration PASS: 32 tables.');
} finally {
  await client.query(`DROP DATABASE "${database}" WITH (FORCE)`);
  await client.end();
}
