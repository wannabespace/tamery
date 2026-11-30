import { once } from 'node:events'
import { createServer, connect as connectSocket } from 'node:net'
import type { AddressInfo } from 'node:net'
import process from 'node:process'

import { defineRelations } from 'drizzle-orm'
import { drizzle as promiseDrizzle } from 'drizzle-orm/node-postgres'
import {
  bigint,
  boolean,
  date,
  interval,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { Effect, Schedule } from 'effect'
import { Pool } from 'pg'
import type { PoolConfig, QueryConfig } from 'pg'

import { drizzle } from '.'

const url = new URL(
  process.env.TEST_DATABASE_URL ??
    'postgres://postgres:postgres@localhost:5432/tamery_test'
)
const database = 'drizzle_effect_test'
const server = new Pool({
  connectionString: Object.assign(new URL(url), { pathname: '/postgres' }).href,
  max: 1,
})
const { rowCount } = await server.query(
  'SELECT 1 FROM pg_database WHERE datname = $1',
  [database]
)
if (!rowCount) {
  await server.query(`CREATE DATABASE ${database}`)
}
await server.end()

export const connectionString = Object.assign(new URL(url), {
  pathname: `/${database}`,
}).href

export const admin = new Pool({ connectionString })

await admin.query(`
  DROP TABLE IF EXISTS posts, users, samples;
  CREATE TABLE users (id uuid PRIMARY KEY, email text NOT NULL UNIQUE);
  CREATE TABLE posts (
    id uuid PRIMARY KEY,
    author_id uuid NOT NULL REFERENCES users (id),
    title text NOT NULL
  );
  CREATE TABLE samples (
    id uuid PRIMARY KEY,
    at timestamp(3),
    at_zone timestamptz,
    day date,
    body jsonb,
    amount numeric,
    big bigint,
    tags text[],
    period interval,
    flag boolean
  );
`)

export const users = pgTable('users', {
  email: text().notNull().unique(),
  id: uuid().primaryKey(),
})

export const posts = pgTable('posts', {
  authorId: uuid('author_id')
    .notNull()
    .references(() => users.id),
  id: uuid().primaryKey(),
  title: text().notNull(),
})

export const samples = pgTable('samples', {
  amount: numeric(),
  at: timestamp({ precision: 3 }),
  atZone: timestamp('at_zone', { withTimezone: true }),
  big: bigint({ mode: 'bigint' }),
  body: jsonb().$type<{ nested: number[] }>(),
  day: date(),
  flag: boolean(),
  id: uuid().primaryKey(),
  period: interval(),
  tags: text().array(),
})

export const relations = defineRelations({ posts, users }, (r) => ({
  posts: {
    author: r.one.users({ from: r.posts.authorId, to: r.users.id }),
  },
  users: { posts: r.many.posts() },
}))

export const newUser = () => {
  const id = crypto.randomUUID()
  return { email: `${id}@tamery.test`, id }
}

export const stored = async (id: string) => {
  const { rowCount: count } = await admin.query(
    'SELECT 1 FROM users WHERE id = $1',
    [id]
  )
  return count
}

export const connect = (config: PoolConfig = {}) => {
  const pool = new Pool({ connectionString, ...config })
  const clientErrors: Error[] = []
  const firstClientError = Promise.withResolvers<Error>()
  const db = drizzle({
    client: pool,
    onClientError: (error) => {
      clientErrors.push(error)
      firstClientError.resolve(error)
    },
    relations,
  })
  return {
    clientErrors,
    db,
    firstClientError: firstClientError.promise,
    pool,
    promiseDb: promiseDrizzle({ client: pool, relations }),
  }
}

export const countStatements = (pool: Pool) => {
  const statements = { most: 0, running: 0 }
  pool.on('connect', (client) => {
    const query = client.query.bind(client)
    Object.assign(client, {
      query: (config: QueryConfig, values?: unknown[]) => {
        statements.running += 1
        statements.most = Math.max(statements.most, statements.running)
        return query(config, values).finally(() => {
          statements.running -= 1
        })
      },
    })
  })
  return statements
}

let lockKey = 0

export const holdLock = async () => {
  lockKey += 1
  const key = lockKey
  const holder = await admin.connect()
  await holder.query('BEGIN')
  await holder.query('SELECT pg_advisory_xact_lock($1)', [key])
  const waiting = Effect.promise(() =>
    admin.query<{ count: number }>(
      "SELECT count(*)::int FROM pg_locks WHERE locktype = 'advisory' AND objid = $1 AND NOT granted",
      [key]
    )
  ).pipe(Effect.map(({ rows }) => rows[0]?.count))
  return {
    key,
    release: async () => {
      await holder.query('ROLLBACK')
      holder.release()
    },
    waiters: () => Effect.runPromise(waiting),
    untilWaited: () =>
      Effect.runPromise(
        waiting.pipe(
          Effect.repeat({
            schedule: Schedule.spaced('10 millis'),
            until: (count) => count === 1,
          })
        )
      ),
  }
}

export const stalledProxy = async () => {
  const sockets = new Set<ReturnType<typeof connectSocket>>()
  let forwarded = false
  const proxy = createServer((socket) => {
    sockets.add(socket)
    if (forwarded) {
      return
    }
    forwarded = true
    const upstream = connectSocket(Number(url.port || 5432), url.hostname)
    sockets.add(upstream)
    socket.pipe(upstream).pipe(socket)
  })
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  return {
    close: () => {
      for (const socket of sockets) {
        socket.destroy()
      }
      proxy.close()
    },
    connectionString: Object.assign(new URL(connectionString), {
      // WARN: Cast: a listening TCP server's address is an AddressInfo.
      host: `127.0.0.1:${(proxy.address() as AddressInfo).port}`,
    }).href,
  }
}
