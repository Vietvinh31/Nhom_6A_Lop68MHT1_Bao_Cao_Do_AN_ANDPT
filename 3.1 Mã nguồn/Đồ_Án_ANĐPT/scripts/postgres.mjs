import 'dotenv/config';
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { runThroughLocalAlias } from './postgres-path.mjs';
if (await runThroughLocalAlias()) process.exit(process.exitCode || 0);
const databaseDir = resolve('.runtime/postgres');
const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'comngon',
  password: process.env.DB_PASSWORD,
  port: 54329,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-h', '127.0.0.1'],
  onLog: console.log,
  onError: console.error,
});
if (!existsSync(databaseDir + '/PG_VERSION')) await pg.initialise();
await pg.start();
const client = pg.getPgClient();
await client.connect();
if (!(await client.query("SELECT 1 FROM pg_database WHERE datname='comngon'")).rowCount)
  await pg.createDatabase('comngon');
await client.end();
console.log('PostgreSQL ready on 127.0.0.1:54329');
for (const event of ['SIGINT', 'SIGTERM'])
  process.on(event, async () => {
    await pg.stop();
    process.exit(0);
  });
setInterval(() => {}, 60000);
