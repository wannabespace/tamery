import { beforeAll, beforeEach, expect, test } from 'bun:test'
import process from 'node:process'

import { NodeRedis } from '@effect/platform-node'
import type { McpServerOAuth } from '@tamery/shared/ai/mcp-servers'
import { getMcpToolName } from '@tamery/shared/ai/mcp-servers'
import { eq } from 'drizzle-orm'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { Client } from 'pg'

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://postgres:postgres@localhost:5432/tamery_test'

Object.assign(process.env, {
  DATABASE_URL,
  ENCRYPTION_SECRET: 'test-encryption-secret-of-32-chars',
  NODE_ENV: 'test',
  USER_KEY_SECRET: 'test-user-key-secret-of-32-chars',
})

const database = new URL(DATABASE_URL)
const admin = new Client({
  connectionString: Object.assign(new URL(DATABASE_URL), {
    pathname: '/postgres',
  }).href,
})
await admin.connect()
const { rowCount } = await admin.query(
  'SELECT 1 FROM pg_database WHERE datname = $1',
  [database.pathname.slice(1)]
)
if (!rowCount) {
  await admin.query(`CREATE DATABASE "${database.pathname.slice(1)}"`)
}
await admin.end()

const { db } = await import('@tamery/db')
const { mcpServers, users } = await import('@tamery/db/schema')
const { migrate } = await import('drizzle-orm/node-postgres/migrator')
const { ApiConfig } = await import('~/platform/config')
const { Db } = await import('~/platform/db')
const { McpServers } = await import('./mcp-servers')
const { McpServersNetwork } = await import('./network')

const SERVER_URL = 'https://mcp.test/mcp'
const SECRET_HEADER = { name: 'X-Api-Key', value: 'header-secret' }
const AUTH_METADATA = {
  authorization_endpoint: 'https://auth.test/authorize',
  code_challenge_methods_supported: ['S256'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  issuer: 'https://auth.test',
  response_types_supported: ['code'],
  token_endpoint: 'https://auth.test/token',
}

const fake = {
  calls: 0,
  failCall: null as Response | null,
  refreshToken: 'refresh-0',
  requests: [] as { headers: Headers; url: string }[],
  requireToken: false,
  resultText: 'done',
  validTokens: new Set<string>(),
}

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    headers: { 'content-type': 'application/json' },
    status,
  })

const answerRpc = (body: {
  id?: number
  method: string
  params?: { protocolVersion?: string }
}) => {
  if (body.id === undefined) {
    return new Response(null, { status: 202 })
  }
  const reply = (result: unknown) =>
    json({ id: body.id, jsonrpc: '2.0', result })
  switch (body.method) {
    case 'initialize': {
      return reply({
        capabilities: { tools: {} },
        protocolVersion: body.params?.protocolVersion,
        serverInfo: { name: 'Fake', version: '1' },
      })
    }
    case 'tools/list': {
      return reply({
        tools: [
          {
            description: 'Creates an issue',
            inputSchema: { type: 'object' },
            name: 'create_issue',
          },
        ],
      })
    }
    default: {
      fake.calls += 1
      return (
        fake.failCall ??
        reply({ content: [{ text: fake.resultText, type: 'text' }] })
      )
    }
  }
}

const answerToken = async (form: URLSearchParams) => {
  await Bun.sleep(20)
  if (
    form.get('grant_type') === 'refresh_token' &&
    form.get('refresh_token') !== fake.refreshToken
  ) {
    return json({ error: 'invalid_grant' }, 400)
  }
  if (
    form.get('grant_type') === 'authorization_code' &&
    form.get('code') !== 'good-code'
  ) {
    return json({ error: 'invalid_grant' }, 400)
  }
  const next = Number(fake.refreshToken.split('-')[1]) + 1
  fake.refreshToken = `refresh-${next}`
  fake.validTokens.add(`access-${next}`)
  return json({
    access_token: `access-${next}`,
    expires_in: 3600,
    refresh_token: fake.refreshToken,
    token_type: 'Bearer',
  })
}

const route = (input: string | URL, init?: RequestInit) => {
  const url = new URL(input)
  const headers = new Headers(init?.headers)
  fake.requests.push({ headers, url: url.href })
  if (url.pathname.startsWith('/.well-known/oauth-protected-resource')) {
    return url.host === 'mcp.test'
      ? json({
          authorization_servers: ['https://auth.test'],
          resource: SERVER_URL,
        })
      : new Response(null, { status: 404 })
  }
  if (url.pathname.startsWith('/.well-known/')) {
    return url.host === 'auth.test'
      ? json(AUTH_METADATA)
      : new Response(null, { status: 404 })
  }
  if (url.href === 'https://auth.test/token') {
    return answerToken(new URLSearchParams(String(init?.body)))
  }
  if (url.href !== SERVER_URL || init?.method !== 'POST') {
    return new Response(null, { status: 405 })
  }
  const token = headers.get('authorization')?.replace('Bearer ', '') ?? ''
  if (fake.requireToken && !fake.validTokens.has(token)) {
    return new Response(null, {
      headers: {
        'www-authenticate':
          'Bearer resource_metadata="https://mcp.test/.well-known/oauth-protected-resource/mcp"',
      },
      status: 401,
    })
  }
  return answerRpc(JSON.parse(String(init.body)))
}

const fakeFetch = (input: string | URL, init?: RequestInit) =>
  Promise.resolve(route(input, init))

const claims = new Set<string>()
const redis = {
  set: (key: string) => {
    if (claims.has(key)) {
      return Promise.resolve(null)
    }
    claims.add(key)
    return Promise.resolve('OK')
  },
}

const runtime = ManagedRuntime.make(
  McpServers.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Db.layer,
        Layer.succeed(ApiConfig, { API_URL: 'https://api.test' } as never),
        Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never),
        Layer.succeed(McpServersNetwork, {
          fetch: fakeFetch,
          isPublic: (url: string) => Effect.succeed(url.startsWith('https://')),
        })
      )
    )
  )
)
const service = await runtime.runPromise(McpServers)
const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect)

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: new URL(
      '../../../../packages/db/migrations',
      import.meta.url
    ).pathname,
  })
})

let userId = ''
let otherUserId = ''

const addUser = async () => {
  const id = SecureRandom.uuidV7Unsafe()
  await db.insert(users).values({
    email: `${id}@tamery.test`,
    id,
    name: 'User',
    normalizedEmail: `${id}@tamery.test`,
  })
  return id
}

const CLIENT = {
  client_id: 'tamery',
  redirect_uris: ['https://api.test/mcp-servers/callback'],
}

const oauth = (patch: Partial<McpServerOAuth>): McpServerOAuth => ({
  client: CLIENT,
  discovery: null,
  startedAt: null,
  state: null,
  tokens: null,
  tokensAt: null,
  verifier: null,
  ...patch,
})

const insertServer = async (
  patch: Partial<typeof mcpServers.$inferInsert> = {}
) => {
  const [row] = await db
    .insert(mcpServers)
    .values({
      headers: [SECRET_HEADER],
      name: 'Jira',
      status: 'ready',
      tools: [
        {
          description: 'Creates an issue',
          inputSchema: { type: 'object' },
          name: 'create_issue',
          title: null,
        },
      ],
      url: SERVER_URL,
      userId,
      ...patch,
    })
    .returning()
  if (!row) {
    throw new Error('No row')
  }
  return row
}

const getRow = async (id: string) => {
  const [row] = await db.select().from(mcpServers).where(eq(mcpServers.id, id))
  return row
}

beforeEach(async () => {
  await db.execute('TRUNCATE users CASCADE')
  claims.clear()
  Object.assign(fake, {
    calls: 0,
    failCall: null,
    refreshToken: 'refresh-0',
    requests: [],
    requireToken: false,
    resultText: 'done',
    validTokens: new Set<string>(),
  })
  userId = await addUser()
  otherUserId = await addUser()
})

test("a sign-in link someone else started never stores this user's tokens in their server", async () => {
  const row = await insertServer({
    oauth: oauth({
      startedAt: Date.now(),
      state: `${SecureRandom.uuidV7Unsafe()}.nonce`,
      verifier: 'verifier',
    }),
    userId: otherUserId,
  })
  const state = `${row.id}.nonce`
  await db
    .update(mcpServers)
    .set({
      oauth: oauth({ startedAt: Date.now(), state, verifier: 'verifier' }),
    })
    .where(eq(mcpServers.id, row.id))

  expect(await run(service.finishSignIn(userId, state, 'good-code'))).toBeNull()
  const stored = await getRow(row.id)
  expect(stored?.oauth?.tokens).toBeNull()
  expect(fake.requests).toHaveLength(0)
})

test('a sign-in finishes only for its owner and only while it is recent', async () => {
  const stale = await insertServer({ name: 'Stale' })
  const staleState = `${stale.id}.nonce`
  await db
    .update(mcpServers)
    .set({
      oauth: oauth({
        startedAt: Date.now() - 11 * 60 * 1000,
        state: staleState,
        verifier: 'verifier',
      }),
    })
    .where(eq(mcpServers.id, stale.id))
  expect(
    await run(service.finishSignIn(userId, staleState, 'good-code'))
  ).toBeNull()

  const fresh = await insertServer()
  const state = `${fresh.id}.nonce`
  await db
    .update(mcpServers)
    .set({
      oauth: oauth({ startedAt: Date.now(), state, verifier: 'verifier' }),
    })
    .where(eq(mcpServers.id, fresh.id))
  fake.requireToken = true
  expect(await run(service.finishSignIn(userId, state, 'good-code'))).toBe(
    'Jira'
  )
  const stored = await getRow(fresh.id)
  expect(stored?.oauth?.state).toBeNull()
  expect(stored?.status).toBe('ready')
})

test('a tool call runs once, however often the window asks', async () => {
  const row = await insertServer()
  const input = {
    args: {},
    chatId: SecureRandom.uuidV7Unsafe(),
    toolCallId: 'call',
    toolName: getMcpToolName(row.id, 'create_issue'),
  }

  const results = await Promise.all([
    run(service.call(userId, input)),
    run(service.call(userId, input)),
  ])

  expect(results.map(({ kind }) => kind).toSorted()).toEqual([
    'claimed',
    'done',
  ])
  expect(fake.calls).toBe(1)
})

test('calls that find an expired token refresh it once, so a rotating server keeps the user signed in', async () => {
  fake.requireToken = true
  const row = await insertServer({
    oauth: oauth({
      tokens: {
        access_token: 'access-0',
        expires_in: 1,
        refresh_token: 'refresh-0',
        token_type: 'Bearer',
      },
      tokensAt: Date.now() - 60_000,
    }),
  })
  const call = (toolCallId: string) =>
    run(
      service.call(userId, {
        args: {},
        chatId: SecureRandom.uuidV7Unsafe(),
        toolCallId,
        toolName: getMcpToolName(row.id, 'create_issue'),
      })
    )

  const results = await Promise.all([call('a'), call('b'), call('c')])

  expect(results.map(({ result }) => result?.text)).toEqual([
    'done',
    'done',
    'done',
  ])
  expect(fake.refreshToken).toBe('refresh-1')
  const stored = await getRow(row.id)
  expect(stored?.status).toBe('ready')
})

test('a call that waits too long for a refresh under way elsewhere answers try again, never hangs', async () => {
  const row = await insertServer({
    oauth: oauth({
      tokens: {
        access_token: 'access-0',
        expires_in: 1,
        refresh_token: 'refresh-0',
        token_type: 'Bearer',
      },
      tokensAt: Date.now() - 60_000,
    }),
  })
  const holder = new Client({ connectionString: DATABASE_URL })
  await holder.connect()
  await holder.query('BEGIN')
  await holder.query('SELECT 1 FROM mcp_servers WHERE id = $1 FOR UPDATE', [
    row.id,
  ])

  const called = await run(
    service.call(userId, {
      args: {},
      chatId: SecureRandom.uuidV7Unsafe(),
      toolCallId: 'call',
      toolName: getMcpToolName(row.id, 'create_issue'),
    })
  )
  await holder.query('ROLLBACK')
  await holder.end()

  expect(called).toEqual({
    kind: 'done',
    result: {
      isError: true,
      text: 'Tamery is renewing its sign-in to this app. Try again in a moment.',
    },
  })
  expect(fake.refreshToken).toBe('refresh-0')
}, 15_000)

test("the user's headers reach only the server's own origin, never its sign-in server", async () => {
  fake.requireToken = true
  fake.validTokens.add('access-x')
  const row = await insertServer({
    oauth: oauth({
      tokens: {
        access_token: 'revoked',
        expires_in: 3600,
        refresh_token: 'refresh-0',
        token_type: 'Bearer',
      },
      tokensAt: Date.now(),
    }),
  })

  await run(
    service.call(userId, {
      args: {},
      chatId: SecureRandom.uuidV7Unsafe(),
      toolCallId: 'call',
      toolName: getMcpToolName(row.id, 'create_issue'),
    })
  )

  const sent = (host: string) =>
    fake.requests.filter(({ url }) => new URL(url).host === host)
  expect(sent('auth.test').length).toBeGreaterThan(0)
  expect(
    sent('auth.test').every(({ headers }) => !headers.has(SECRET_HEADER.name))
  ).toBe(true)
  expect(
    sent('mcp.test').some(
      ({ headers }) => headers.get(SECRET_HEADER.name) === SECRET_HEADER.value
    )
  ).toBe(true)
})

test("a failing or oversized answer reaches the chat as a short error, never the server's text", async () => {
  const row = await insertServer()
  const call = (toolCallId: string) =>
    run(
      service.call(userId, {
        args: {},
        chatId: SecureRandom.uuidV7Unsafe(),
        toolCallId,
        toolName: getMcpToolName(row.id, 'create_issue'),
      })
    )

  fake.failCall = new Response('upstream echoed header-secret', { status: 500 })
  expect(await call('failed')).toEqual({
    kind: 'done',
    result: { isError: true, text: "The app's server answered with HTTP 500." },
  })

  fake.failCall = null
  fake.resultText = 'x'.repeat(5 * 1024 * 1024)
  expect(await call('huge')).toEqual({
    kind: 'done',
    result: { isError: true, text: "The app's server sent more than 4 MB." },
  })
})

test('a ready server that fails its hourly refresh keeps its tools in the chat', async () => {
  const row = await insertServer({
    toolsListedAt: new Date(0),
    url: 'https://down.test/mcp',
  })

  const before = await run(service.chatTools(userId, []))
  await run(before.refreshStale)
  const stored = await getRow(row.id)
  const after = await run(service.chatTools(userId, []))

  expect(stored?.status).toBe('ready')
  expect(after.tools).toHaveLength(1)
})

test('adds at once never pass the cap', async () => {
  const results = await Promise.all(
    Array.from({ length: 25 }, (_, index) =>
      run(
        service.add(userId, {
          headers: [],
          name: `Server ${index}`,
          url: SERVER_URL,
        })
      )
    )
  )

  expect(results.filter(({ kind }) => kind === 'added')).toHaveLength(20)
  expect(await db.$count(mcpServers, eq(mcpServers.userId, userId))).toBe(20)
})

test('Tamery takes only a public HTTPS server', async () => {
  expect(
    await run(
      service.add(userId, {
        headers: [],
        name: 'Paper',
        url: 'http://mcp.paper.design',
      })
    )
  ).toEqual({ kind: 'private' })
})

test('a tool keeps its name when another server goes, so a pending call never reaches a different server', async () => {
  const first = await insertServer()
  const second = await insertServer()
  const before = await run(service.list(userId))
  await db.delete(mcpServers).where(eq(mcpServers.id, first.id))
  const after = await run(service.list(userId))

  expect(after[0]?.tools).toEqual(
    before.find(({ id }) => id === second.id)?.tools
  )
  expect(before[0]?.tools[0]?.name).not.toBe(before[1]?.tools[0]?.name)
})

test('no service call hands out a stored header, token or keyed URL', async () => {
  await insertServer({ url: `${SERVER_URL}?key=url-secret` })
  await insertServer({
    oauth: oauth({
      tokens: { access_token: 'access-secret', token_type: 'Bearer' },
      tokensAt: Date.now(),
    }),
  })

  const listed = JSON.stringify(await run(service.list(userId)))

  expect(listed).not.toContain(SECRET_HEADER.value)
  expect(listed).not.toContain('access-secret')
  expect(listed).not.toContain('url-secret')
  expect(Object.keys(service)).not.toContain('access')
})

test('a chat tool carries its server name and title, so a call shows them on a device that never saw the server', async () => {
  await insertServer()
  const local = {
    name: 'Warehouse',
    serverId: SecureRandom.uuidV7Unsafe(),
    tools: [
      {
        description: 'Looks up stock',
        inputSchema: { type: 'object' },
        name: 'qa_inventory_lookup',
        title: 'Look up stock',
      },
    ],
  }

  const { tools } = await run(service.chatTools(userId, [local]))

  expect(tools.map(({ title }) => title)).toEqual([
    'Jira: create_issue',
    'Warehouse: Look up stock',
  ])
})
