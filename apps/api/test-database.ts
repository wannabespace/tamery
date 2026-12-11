import { afterAll } from 'bun:test'

import { db } from '@tamery/db'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'

import { TEST_DATABASE_URL } from './test-env'

const name = new URL(TEST_DATABASE_URL).pathname.slice(1)
const admin = new Client({
  connectionString: Object.assign(new URL(TEST_DATABASE_URL), {
    pathname: '/postgres',
  }).href,
})
await admin.connect()
// WARN(race): every checkout on a machine shares this database and each file truncates it, so a file holds this lock until it ends.
await admin.query('SELECT pg_advisory_lock(hashtext($1))', [name])
afterAll(() => admin.end())
const { rowCount } = await admin.query(
  'SELECT 1 FROM pg_database WHERE datname = $1',
  [name]
)
if (!rowCount) {
  await admin.query(`CREATE DATABASE "${name}"`)
}

await migrate(db, {
  migrationsFolder: new URL('../../packages/db/migrations', import.meta.url)
    .pathname,
})
