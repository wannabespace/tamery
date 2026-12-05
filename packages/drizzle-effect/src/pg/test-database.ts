import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer, connect as connectSocket } from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { TLSSocket } from 'node:tls'
import { promisify } from 'node:util'

import { defineRelations } from 'drizzle-orm'
import { drizzle as promiseDrizzle } from 'drizzle-orm/node-postgres'
import {
  bigint,
  boolean,
  date,
  interval,
  json,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { Effect, Schedule } from 'effect'
import { Pool } from 'pg'
import type { PoolConfig, QueryConfig } from 'pg'

import { drizzle } from './index'

const url = new URL(
  process.env.TEST_DATABASE_URL ??
    'postgres://postgres:postgres@localhost:5432/tamery_test'
)
const database = 'drizzle_effect_test'
const upstreamPort = Number(url.port || 5432)
const ssl = url.searchParams.has('sslmode')
  ? { rejectUnauthorized: false }
  : undefined
export const serverUsesTls = Boolean(ssl)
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
  DROP TYPE IF EXISTS post_kind;
  CREATE TYPE post_kind AS ENUM ('note', 'draft');
  CREATE TABLE users (id uuid PRIMARY KEY, email text NOT NULL UNIQUE);
  CREATE TABLE posts (
    id uuid PRIMARY KEY,
    author_id uuid NOT NULL REFERENCES users (id),
    title text NOT NULL,
    created_at timestamp(3),
    kind post_kind,
    meta json,
    score numeric,
    views bigint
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

export const postKind = pgEnum('post_kind', ['note', 'draft'])

export const posts = pgTable('posts', {
  authorId: uuid('author_id')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { precision: 3 }),
  id: uuid().primaryKey(),
  kind: postKind(),
  meta: json().$type<{ tags: string[] }>(),
  score: numeric({ mode: 'number' }),
  title: text().notNull(),
  views: bigint({ mode: 'number' }),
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
  pool.on('error', (error) => {
    clientErrors.push(error)
    firstClientError.resolve(error)
  })
  const db = drizzle({ client: pool, relations })
  return {
    [Symbol.asyncDispose]: async () => {
      if (!pool.ending) {
        await pool.end()
      }
    },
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

export const temporaryRole = async () => {
  const user = `drizzle_effect_${crypto.randomUUID().replaceAll('-', '')}`
  const password = crypto.randomUUID()
  await admin.query(
    `CREATE ROLE ${user} LOGIN PASSWORD '${password}' CONNECTION LIMIT 1; GRANT ALL ON users TO ${user}`
  )
  return {
    [Symbol.asyncDispose]: async () => {
      await admin.query(`DROP OWNED BY ${user}; DROP ROLE ${user}`)
    },
    config: {
      database,
      host: url.hostname,
      password,
      port: upstreamPort,
      ssl,
      user,
    },
    locksHeld: async () => {
      const { rows } = await admin.query<{ count: number }>(
        'SELECT count(*)::int FROM pg_locks JOIN pg_stat_activity USING (pid) WHERE usename = $1',
        [user]
      )
      return rows[0]?.count
    },
  }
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
  const untilWaiters = (waiters: number) =>
    Effect.runPromise(
      waiting.pipe(
        Effect.repeat({
          schedule: Schedule.spaced('10 millis'),
          until: (count) => count === waiters,
        })
      )
    )
  let released = false
  const release = async () => {
    if (released) {
      return
    }
    released = true
    await holder.query('ROLLBACK')
    holder.release()
  }
  return {
    [Symbol.asyncDispose]: release,
    key,
    release,
    untilFree: () => untilWaiters(0),
    untilWaited: () => untilWaiters(1),
    waiters: () => Effect.runPromise(waiting),
  }
}

const listen = async (
  accept: (socket: Socket, forward: (socket: Socket) => void) => void,
  socketPath?: string
) => {
  const sockets = new Set<Socket>()
  const forward = (socket: Socket) => {
    const upstream = connectSocket(upstreamPort, url.hostname)
    sockets.add(upstream)
    socket.pipe(upstream).pipe(socket)
  }
  const listener = createServer((socket) => {
    sockets.add(socket)
    accept(socket, forward)
  })
  if (socketPath) {
    listener.listen(socketPath)
  } else {
    listener.listen(0, '127.0.0.1')
  }
  await once(listener, 'listening')
  return {
    close: async () => {
      for (const socket of sockets) {
        socket.destroy()
      }
      listener.close()
      await once(listener, 'close')
    },
    connectionString: (search = new URL(connectionString).search) =>
      Object.assign(new URL(connectionString), {
        // WARN(cast): A listening TCP server's address is an AddressInfo.
        host: `127.0.0.1:${(listener.address() as AddressInfo).port}`,
        search,
      }).href,
    forward,
    sockets,
  }
}

export const proxy = async () => {
  const heldSockets: Socket[] = []
  const held = Promise.withResolvers<null>()
  let forwarding: 'all' | 'hold' | 'reset' = 'all'
  const relay = await listen((socket, forward) => {
    if (forwarding === 'reset') {
      socket.resetAndDestroy()
    } else if (forwarding === 'hold') {
      heldSockets.push(socket)
      held.resolve(null)
    } else {
      forward(socket)
    }
  })
  return {
    [Symbol.asyncDispose]: relay.close,
    connectionString: relay.connectionString(),
    forwardHeld: () => {
      forwarding = 'all'
      for (const socket of heldSockets.splice(0)) {
        relay.forward(socket)
      }
    },
    held: held.promise,
    holdNew: () => {
      forwarding = 'hold'
    },
    pauseAll: () => {
      forwarding = 'hold'
      for (const socket of relay.sockets) {
        socket.unpipe()
        socket.pause()
      }
    },
    resetNew: () => {
      forwarding = 'reset'
    },
  }
}

export const unixSocket = async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'pg-'))
  const relay = await listen(
    (socket, forward) => forward(socket),
    path.join(directory, `.s.PGSQL.${upstreamPort}`)
  )
  return {
    [Symbol.asyncDispose]: async () => {
      await relay.close()
      await rm(directory, { force: true, recursive: true })
    },
    config: {
      connectionString: undefined,
      database,
      host: directory,
      password: url.password,
      port: upstreamPort,
      ssl,
      user: url.username,
    },
  }
}

const SSL_REQUEST = Buffer.from([0, 0, 0, 8, 4, 210, 22, 47])

export const tlsTerminator = async (negotiation: 'direct' | 'postgres') => {
  // WARN(engine): LibreSSL takes "-" as a file name and Linux cannot reopen a socket stdout as /dev/stdout: write files. Bun rejects explicit EC params: keep named_curve.
  const [key, cert] = await Effect.runPromise(
    Effect.acquireUseRelease(
      Effect.promise(() => mkdtemp(path.join(tmpdir(), 'tls-'))),
      (directory) =>
        Effect.tryPromise(async () => {
          const keyFile = path.join(directory, 'key.pem')
          const certFile = path.join(directory, 'cert.pem')
          await promisify(execFile)('openssl', [
            'req',
            '-x509',
            '-newkey',
            'ec',
            '-pkeyopt',
            'ec_paramgen_curve:prime256v1',
            '-pkeyopt',
            'ec_param_enc:named_curve',
            '-nodes',
            '-subj',
            '/CN=localhost',
            '-days',
            '1',
            '-keyout',
            keyFile,
            '-out',
            certFile,
          ])
          return Promise.all([
            readFile(keyFile, 'utf-8'),
            readFile(certFile, 'utf-8'),
          ])
        }),
      (directory) =>
        Effect.promise(() => rm(directory, { force: true, recursive: true }))
    )
  )
  const firstPackets: Buffer[] = []
  const relay = await listen((socket, forward) => {
    const terminate = () => {
      const secure = new TLSSocket(socket, {
        cert,
        isServer: true,
        key,
      })
      secure.once('data', (packet: Buffer) => {
        firstPackets.push(packet)
        secure.unshift(packet)
        forward(secure)
      })
    }
    if (negotiation === 'direct') {
      terminate()
      return
    }
    socket.once('data', (request: Buffer) => {
      if (!request.equals(SSL_REQUEST)) {
        socket.destroy()
        return
      }
      socket.write('S')
      terminate()
    })
  })
  return {
    [Symbol.asyncDispose]: relay.close,
    connectionString: relay.connectionString(
      `?sslmode=no-verify&sslnegotiation=${negotiation}`
    ),
    firstPackets,
  }
}
