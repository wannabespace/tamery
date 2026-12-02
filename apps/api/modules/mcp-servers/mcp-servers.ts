import { NodeRedis } from '@effect/platform-node'
import {
  auth,
  UnauthorizedError,
} from '@modelcontextprotocol/sdk/client/auth.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mcpServers, users } from '@tamery/db/schema'
import type {
  McpFetch,
  McpServerHeader,
  McpServerOAuth,
  McpServerStatus,
  McpServerTool,
} from '@tamery/shared/mcp-servers'
import {
  describeMcpFailure,
  describeMcpTool,
  findMcpTool,
  fitMcpTools,
  getMcpCallArguments,
  getMcpToolName,
  limitMcpResponses,
  listMcpServerTools,
  MAX_MCP_SERVERS,
  MCP_ARGS_CHARS,
  toMcpToolResult,
} from '@tamery/shared/mcp-servers'
import { and, asc, eq, isNull, lt, or } from 'drizzle-orm'
import { Context, Duration, Effect, Layer, Result, Schema } from 'effect'

import { safeEqual } from '~/lib/safe-equal'
import { underLock } from '~/modules/billing'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'

import { McpServersNetwork } from './network'
import { createOAuth } from './oauth'

type McpServerRow = typeof mcpServers.$inferSelect

const CALL_TIMEOUT = Duration.minutes(2)
const LIST_TIMEOUT = Duration.seconds(20)
const REFRESH_TIMEOUT = Duration.seconds(15)
const STALE_TOOLS_MS = 60 * 60 * 1000
const SIGN_IN_MS = 10 * 60 * 1000
const RUN_CLAIM_SECONDS = 7 * 24 * 60 * 60

const isServerId = Schema.is(Schema.String.check(Schema.isUUID(7)))

const withSignal =
  (fetchFn: McpFetch, signal: AbortSignal): McpFetch =>
  (input, init) =>
    fetchFn(input, {
      ...init,
      signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal,
    })

const make = Effect.gen(function* makeMcpServers() {
  const db = yield* Db
  const { API_URL } = yield* ApiConfig
  const { client: redis } = yield* NodeRedis.NodeRedis
  const network = yield* McpServersNetwork
  const fetchPublic = limitMcpResponses(network.fetch)
  const redirectUrl = `${API_URL}/mcp-servers/callback`

  const getRows = (userId: string) =>
    db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.userId, userId))
      .orderBy(asc(mcpServers.createdAt), asc(mcpServers.id))

  const lockRow = (id: string) =>
    db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.id, id))
      .for('update')
      .pipe(Effect.map(([row]) => row ?? null))

  const getOAuth = (row: McpServerRow) =>
    createOAuth({ oauth: row.oauth, redirectUrl, serverId: row.id })

  // WARN(race): Writes the SDK's OAuth changes only over the state they started from, so a slower call never overwrites a newer refresh or sign-in.
  const saveOAuth = Effect.fn(function* saveOAuth(
    id: string,
    before: string,
    after: McpServerOAuth
  ) {
    if (JSON.stringify(after) === before) {
      return
    }
    yield* db.transaction(() =>
      Effect.gen(function* saveLatest() {
        const row = yield* lockRow(id)
        if (row && JSON.stringify(getOAuth(row).state) === before) {
          yield* db
            .update(mcpServers)
            .set({ oauth: after })
            .where(eq(mcpServers.id, id))
        }
      })
    )
  })

  // WARN(race): One refresh per server at a time under its row lock: Atlassian rotates refresh tokens, so a second refresh with the old one signs the user out.
  const withFreshTokens = Effect.fn(function* withFreshTokens(
    row: McpServerRow
  ) {
    if (!getOAuth(row).isExpired()) {
      return row
    }
    return yield* underLock(
      db,
      Effect.gen(function* refreshTokens() {
        const locked = yield* lockRow(row.id)
        if (!locked) {
          return row
        }
        const oauth = getOAuth(locked)
        if (!oauth.isExpired()) {
          return locked
        }
        // WARN(race): A signal, not Effect.timeout: `underLock` is uninterruptible, so only the signal ends a refresh that hangs.
        yield* Effect.tryPromise(() =>
          auth(oauth.provider, {
            fetchFn: withSignal(
              fetchPublic,
              AbortSignal.timeout(Duration.toMillis(REFRESH_TIMEOUT))
            ),
            serverUrl: locked.url,
          })
        ).pipe(Effect.ignore)
        yield* db
          .update(mcpServers)
          .set({ oauth: oauth.state })
          .where(eq(mcpServers.id, locked.id))
        return { ...locked, oauth: oauth.state }
      })
    )
  })

  const withClient = Effect.fn(function* withClient<A>(
    stored: McpServerRow,
    timeout: Duration.Duration,
    work: (client: Client, signal: AbortSignal) => Promise<A>
  ) {
    const row = yield* withFreshTokens(stored).pipe(
      Effect.catchTag('LockTimedOut', () => Effect.succeed(null))
    )
    if (!row) {
      return {
        authorizationUrl: null,
        error:
          'Tamery is renewing its sign-in to this app. Try again in a moment.',
        needsSignIn: false,
        ok: false as const,
      }
    }
    const oauth = getOAuth(row)
    const before = JSON.stringify(oauth.state)
    const { origin } = new URL(row.url)
    const result = yield* Effect.tryPromise(async (signal) => {
      const client = new Client({ name: 'Tamery', version: '1.0.0' })
      await client.connect(
        new StreamableHTTPClientTransport(new URL(row.url), {
          authProvider: oauth.provider,
          // WARN(security): The user's headers go only to the server's own origin, never to its OAuth discovery or token endpoints elsewhere.
          fetch: (input, init) => {
            const headers = new Headers(init?.headers)
            if (new URL(input).origin === origin) {
              for (const { name, value } of row.headers) {
                if (!headers.has(name)) {
                  headers.set(name, value)
                }
              }
            }
            return withSignal(fetchPublic, signal)(input, { ...init, headers })
          },
        }),
        { signal }
      )
      try {
        return await work(client, signal)
      } finally {
        await client.close()
      }
    }).pipe(Effect.timeout(timeout), Effect.result)
    yield* saveOAuth(row.id, before, oauth.state)
    if (Result.isSuccess(result)) {
      return { ok: true as const, value: result.success }
    }
    const authorizationUrl = oauth.getAuthorizationUrl()
    return {
      authorizationUrl: authorizationUrl?.href ?? null,
      error: describeMcpFailure(result.failure),
      needsSignIn:
        !!authorizationUrl || result.failure instanceof UnauthorizedError,
      ok: false as const,
    }
  })

  const refresh = Effect.fn(function* refresh(row: McpServerRow) {
    const outcome = yield* withClient(row, LIST_TIMEOUT, (client, signal) =>
      Effect.runPromise(listMcpServerTools(client, signal))
    )
    // WARN(contract): A failure without a sign-in keeps a ready server, so one timeout in the hourly refresh never drops its tools from the chat.
    const getStatus = (): McpServerStatus => {
      if (outcome.ok || (!outcome.needsSignIn && row.status === 'ready')) {
        return 'ready'
      }
      return outcome.needsSignIn ? 'sign-in' : 'unreachable'
    }
    const status = getStatus()
    yield* db
      .update(mcpServers)
      .set({
        status,
        toolsListedAt: new Date(),
        ...(outcome.ok && { tools: outcome.value }),
      })
      .where(eq(mcpServers.id, row.id))
    return {
      authorizationUrl: outcome.ok ? null : outcome.authorizationUrl,
      error: outcome.ok || outcome.needsSignIn ? null : outcome.error,
      status,
    }
  })

  // WARN(race): The conditional update is the claim, so turns arriving together refresh a stale server once.
  const refreshIfStale = Effect.fn(function* refreshIfStale(row: McpServerRow) {
    const [claimed] = yield* db
      .update(mcpServers)
      .set({ toolsListedAt: new Date() })
      .where(
        and(
          eq(mcpServers.id, row.id),
          or(
            isNull(mcpServers.toolsListedAt),
            lt(mcpServers.toolsListedAt, new Date(Date.now() - STALE_TOOLS_MS))
          )
        )
      )
      .returning({ id: mcpServers.id })
    if (claimed) {
      yield* refresh(row)
    }
  })

  const getOwned = Effect.fn(function* getOwned(userId: string, id: string) {
    const [row] = yield* db
      .select()
      .from(mcpServers)
      .where(and(eq(mcpServers.id, id), eq(mcpServers.userId, userId)))
    return row ?? null
  })

  return {
    add: Effect.fn(function* add(
      userId: string,
      input: { headers: McpServerHeader[]; name: string; url: string }
    ) {
      if (!(yield* network.isPublic(input.url))) {
        return { kind: 'private' as const }
      }
      // WARN(race): The user row lock serializes a user's adds, or two at once both fit under the cap.
      const row = yield* db.transaction(() =>
        Effect.gen(function* insert() {
          yield* db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .for('update')
          const count = yield* db.$count(
            mcpServers,
            eq(mcpServers.userId, userId)
          )
          if (count >= MAX_MCP_SERVERS) {
            return null
          }
          const [inserted] = yield* db
            .insert(mcpServers)
            .values({ ...input, userId })
            .returning()
          return inserted ?? null
        })
      )
      if (!row) {
        return { kind: 'full' as const }
      }
      return { id: row.id, kind: 'added' as const, ...(yield* refresh(row)) }
    }),
    call: Effect.fn(function* call(
      userId: string,
      input: {
        args: unknown
        chatId: string
        toolCallId: string
        toolName: string
      }
    ) {
      const rows = yield* getRows(userId)
      const found = findMcpTool(
        rows.filter(({ enabled }) => enabled),
        input.toolName
      )
      if (!found) {
        return { kind: 'missing' as const }
      }
      const args = getMcpCallArguments(input.args)
      if (JSON.stringify(args).length > MCP_ARGS_CHARS) {
        return {
          kind: 'done' as const,
          result: {
            isError: true,
            text: 'The tool call is too large to send.',
          },
        }
      }
      // WARN(race): The claim is the run: a retried request or another window never runs the same call twice, even after a lost answer.
      const claimed = yield* Effect.promise(() =>
        redis.set(`mcp-servers:run:${input.chatId}:${input.toolCallId}`, '1', {
          condition: 'NX',
          expiration: { type: 'EX', value: RUN_CLAIM_SECONDS },
        })
      )
      if (!claimed) {
        return { kind: 'claimed' as const }
      }
      const outcome = yield* withClient(
        found.server,
        CALL_TIMEOUT,
        async (client, signal) => {
          const result = await client.callTool(
            { arguments: args, name: found.tool.name },
            undefined,
            { signal, timeout: Duration.toMillis(CALL_TIMEOUT) }
          )
          return 'toolResult' in result
            ? { structuredContent: { toolResult: result.toolResult } }
            : result
        }
      )
      if (outcome.ok) {
        return { kind: 'done' as const, result: toMcpToolResult(outcome.value) }
      }
      if (outcome.needsSignIn) {
        yield* db
          .update(mcpServers)
          .set({ status: 'sign-in' })
          .where(eq(mcpServers.id, found.server.id))
      }
      return {
        kind: 'done' as const,
        result: {
          isError: true,
          text: outcome.needsSignIn
            ? `Tamery is signed out of ${found.server.name}. The user signs in again in Settings → AI.`
            : outcome.error,
        },
      }
    }),
    chatTools: Effect.fn(function* chatTools(
      userId: string,
      local: readonly {
        name: string
        serverId: string
        tools: readonly McpServerTool[]
      }[]
    ) {
      const rows = (yield* getRows(userId)).filter(({ enabled }) => enabled)
      const servers = [
        ...rows.map((row) => ({
          id: row.id,
          name: row.name,
          tools: row.status === 'ready' ? (row.tools ?? []) : [],
        })),
        ...local.map(({ name, serverId, tools }) => ({
          id: serverId,
          name,
          tools,
        })),
      ]
      return {
        refreshStale: Effect.forEach(
          rows.filter(({ status }) => status === 'ready'),
          refreshIfStale,
          { discard: true }
        ),
        tools: fitMcpTools(
          servers.flatMap((server) =>
            server.tools.map((tool) => ({
              description: describeMcpTool(server.name, tool),
              inputSchema: tool.inputSchema,
              name: getMcpToolName(server.id, tool.name),
            }))
          )
        ),
      }
    }),
    connect: Effect.fn(function* connect(userId: string, id: string) {
      const row = yield* getOwned(userId, id)
      return row ? yield* refresh(row) : null
    }),
    /** WARN(security): Finishes only the signed-in owner's own recent sign-in, or a link to an attacker's sign-in would store the victim's tokens in the attacker's row. */
    finishSignIn: Effect.fn(function* finishSignIn(
      userId: string,
      state: string,
      code: string
    ) {
      const [id = ''] = state.split('.')
      if (!isServerId(id)) {
        return null
      }
      const row = yield* getOwned(userId, id)
      if (
        !row?.oauth?.state ||
        (row.oauth.startedAt ?? 0) < Date.now() - SIGN_IN_MS ||
        !safeEqual(state, row.oauth.state)
      ) {
        return null
      }
      const oauth = getOAuth(row)
      const before = JSON.stringify(oauth.state)
      const signedIn = yield* Effect.tryPromise((signal) =>
        auth(oauth.provider, {
          authorizationCode: code,
          fetchFn: withSignal(fetchPublic, signal),
          serverUrl: row.url,
        })
      ).pipe(Effect.timeout(REFRESH_TIMEOUT), Effect.result)
      const after = { ...oauth.state, startedAt: null, state: null }
      yield* saveOAuth(row.id, before, after)
      if (Result.isFailure(signedIn)) {
        return null
      }
      yield* refresh({ ...row, oauth: after })
      return row.name
    }),
    list: Effect.fn(function* list(userId: string) {
      const rows = yield* getRows(userId)
      return rows.map((row) => ({
        createdAt: row.createdAt,
        enabled: row.enabled,
        headers: row.headers.map(({ name }) => name),
        host: new URL(row.url).host,
        id: row.id,
        name: row.name,
        status: row.status,
        tools: (row.tools ?? []).map((tool) => ({
          name: getMcpToolName(row.id, tool.name),
          title: tool.title ?? tool.name,
        })),
      }))
    }),
    remove: (userId: string, id: string) =>
      db
        .delete(mcpServers)
        .where(and(eq(mcpServers.id, id), eq(mcpServers.userId, userId))),
    setEnabled: (userId: string, id: string, enabled: boolean) =>
      db
        .update(mcpServers)
        .set({ enabled })
        .where(and(eq(mcpServers.id, id), eq(mcpServers.userId, userId))),
  }
})

export class McpServers extends Context.Service<
  McpServers,
  Effect.Success<typeof make>
>()('mcp-servers/McpServers') {
  static readonly layer = Layer.effect(this, make)
}
