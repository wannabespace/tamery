import {
  auth,
  UnauthorizedError,
} from '@modelcontextprotocol/sdk/client/auth.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { isPublicEndpoint, publicFetch } from '@tamery/ai/models'
import { mcpServers } from '@tamery/db/schema'
import type {
  McpServerHeader,
  McpServerStatus,
  McpServerTool,
} from '@tamery/shared/mcp-servers'
import {
  findMcpTool,
  getMcpServerKey,
  getMcpToolName,
  listMcpServerTools,
  MAX_MCP_SERVERS,
  toMcpToolResult,
} from '@tamery/shared/mcp-servers'
import { toError } from '@tamery/shared/utils'
import { and, asc, eq } from 'drizzle-orm'
import { Context, Effect, Layer, Result, Schema } from 'effect'

import { safeEqual } from '~/lib/safe-equal'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'

import { createOAuth } from './oauth'

type McpServerRow = typeof mcpServers.$inferSelect

const CALL_TIMEOUT = '2 minutes'
const LIST_TIMEOUT = '20 seconds'
const STALE_TOOLS_MS = 60 * 60 * 1000

const isServerId = Schema.is(Schema.String.check(Schema.isUUID(7)))

const make = Effect.gen(function* makeMcpServers() {
  const db = yield* Db
  const { API_URL } = yield* ApiConfig
  const redirectUrl = `${API_URL}/mcp-servers/callback`

  const getRows = (userId: string) =>
    db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.userId, userId))
      .orderBy(asc(mcpServers.createdAt), asc(mcpServers.id))

  const withClient = Effect.fn(function* withClient<A>(
    row: McpServerRow,
    work: (client: Client) => Promise<A>
  ) {
    const oauth = createOAuth({
      oauth: row.oauth,
      redirectUrl,
      serverId: row.id,
    })
    const client = new Client({ name: 'Tamery', version: '1.0.0' })
    const result = yield* Effect.tryPromise({
      catch: toError,
      try: async () => {
        await client.connect(
          new StreamableHTTPClientTransport(new URL(row.url), {
            authProvider: oauth.provider,
            fetch: publicFetch,
            requestInit: {
              headers: row.headers.map(({ name, value }) => [name, value]),
            },
          })
        )
        try {
          return await work(client)
        } finally {
          await client.close()
        }
      },
    }).pipe(Effect.result)
    yield* db
      .update(mcpServers)
      .set({ oauth: oauth.state })
      .where(eq(mcpServers.id, row.id))
    if (Result.isSuccess(result)) {
      return { ok: true as const, value: result.success }
    }
    const authorizationUrl = oauth.getAuthorizationUrl()
    return {
      authorizationUrl: authorizationUrl?.href ?? null,
      error: result.failure,
      needsSignIn:
        !!authorizationUrl || result.failure instanceof UnauthorizedError,
      ok: false as const,
    }
  })

  const refresh = Effect.fn(function* refresh(row: McpServerRow) {
    const outcome = yield* withClient(row, listMcpServerTools).pipe(
      Effect.timeout(LIST_TIMEOUT),
      Effect.orElseSucceed(() => null)
    )
    const getStatus = (): McpServerStatus => {
      if (outcome?.ok) {
        return 'ready'
      }
      return outcome?.needsSignIn ? 'sign-in' : 'unreachable'
    }
    const status = getStatus()
    yield* db
      .update(mcpServers)
      .set({ status, ...(outcome?.ok && { tools: outcome.value }) })
      .where(eq(mcpServers.id, row.id))
    return {
      authorizationUrl:
        outcome && !outcome.ok ? outcome.authorizationUrl : null,
      error:
        outcome && !outcome.ok && !outcome.needsSignIn
          ? outcome.error.message
          : null,
      status,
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
      const rows = yield* getRows(userId)
      if (rows.length >= MAX_MCP_SERVERS) {
        return null
      }
      const local = !(yield* isPublicEndpoint(input.url))
      const [row] = yield* db
        .insert(mcpServers)
        .values({ ...input, local, userId })
        .returning()
      if (!row) {
        return null
      }
      return {
        id: row.id,
        ...(local
          ? { authorizationUrl: null, error: null, status: null }
          : yield* refresh(row)),
      }
    }),
    /** WARN(security): The only way a server's secrets leave the API: a desktop window runs local servers and gives agents what the chat may use. */
    access: Effect.fn(function* access(userId: string) {
      const rows = yield* getRows(userId)
      return yield* Effect.forEach(
        rows.filter(({ enabled }) => enabled),
        Effect.fn(function* withFreshTokens(row) {
          const oauth = createOAuth({
            oauth: row.oauth,
            redirectUrl,
            serverId: row.id,
          })
          if (!row.local && oauth.isExpired()) {
            yield* Effect.tryPromise(() =>
              auth(oauth.provider, { fetchFn: publicFetch, serverUrl: row.url })
            ).pipe(Effect.ignore)
            yield* db
              .update(mcpServers)
              .set({ oauth: oauth.state })
              .where(eq(mcpServers.id, row.id))
          }
          const tokens = row.local
            ? null
            : yield* Effect.promise(() =>
                Promise.resolve(oauth.provider.tokens())
              )
          const token = tokens?.access_token ?? null
          return {
            headers: token
              ? [
                  ...row.headers,
                  { name: 'Authorization', value: `Bearer ${token}` },
                ]
              : row.headers,
            id: row.id,
            local: row.local,
            name: getMcpServerKey(rows, row.id),
            url: row.url,
          }
        }),
        { concurrency: 'unbounded' }
      )
    }),
    call: Effect.fn(function* call(
      userId: string,
      input: { approved: boolean; args: unknown; toolName: string }
    ) {
      const rows = yield* getRows(userId)
      const found = findMcpTool(rows, input.toolName)
      if (!found?.server.enabled || found.server.local) {
        return { kind: 'missing' as const }
      }
      if (!found.tool.readOnly && !input.approved) {
        return { kind: 'unapproved' as const }
      }
      const outcome = yield* withClient(found.server, async (client) => {
        const result = await client.callTool({
          arguments:
            input.args && typeof input.args === 'object'
              ? Object.fromEntries(Object.entries(input.args))
              : {},
          name: found.tool.name,
        })
        return 'toolResult' in result
          ? { structuredContent: { toolResult: result.toolResult } }
          : result
      }).pipe(Effect.timeout(CALL_TIMEOUT))
      if (outcome.ok) {
        return {
          kind: 'done' as const,
          result: toMcpToolResult(outcome.value),
        }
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
            : outcome.error.message,
        },
      }
    }),
    chatTools: Effect.fn(function* chatTools(
      userId: string,
      local: readonly { serverId: string; tools: readonly McpServerTool[] }[]
    ) {
      const rows = yield* getRows(userId)
      const stale = rows.filter(
        (row) =>
          row.enabled &&
          !row.local &&
          row.status === 'ready' &&
          row.updatedAt.getTime() < Date.now() - STALE_TOOLS_MS
      )
      const tools = rows.flatMap((row) => {
        if (!row.enabled) {
          return []
        }
        const listed = row.local
          ? local.find(({ serverId }) => serverId === row.id)?.tools
          : row.status === 'ready' && row.tools
        return (listed || []).map((tool) => ({
          description: `${tool.title ?? tool.name}, in the user's ${row.name}: ${tool.description}`,
          inputSchema: tool.inputSchema,
          name: getMcpToolName(rows, row.id, tool.name),
        }))
      })
      return {
        refreshStale: Effect.forEach(stale, refresh, { discard: true }),
        tools,
      }
    }),
    connect: Effect.fn(function* connect(userId: string, id: string) {
      const row = yield* getOwned(userId, id)
      return row && !row.local ? yield* refresh(row) : null
    }),
    finishSignIn: Effect.fn(function* finishSignIn(
      state: string,
      code: string
    ) {
      const [id = ''] = state.split('.')
      if (!isServerId(id)) {
        return null
      }
      const [row] = yield* db
        .select()
        .from(mcpServers)
        .where(eq(mcpServers.id, id))
      if (!row?.oauth?.state || !safeEqual(state, row.oauth.state)) {
        return null
      }
      const oauth = createOAuth({
        oauth: row.oauth,
        redirectUrl,
        serverId: row.id,
      })
      const signedIn = yield* Effect.tryPromise(() =>
        auth(oauth.provider, {
          authorizationCode: code,
          fetchFn: publicFetch,
          serverUrl: row.url,
        })
      ).pipe(Effect.result)
      const stored = { ...row, oauth: { ...oauth.state, state: null } }
      yield* db
        .update(mcpServers)
        .set({ oauth: stored.oauth })
        .where(eq(mcpServers.id, row.id))
      if (Result.isFailure(signedIn)) {
        return null
      }
      yield* refresh(stored)
      return row.name
    }),
    list: Effect.fn(function* list(userId: string) {
      const rows = yield* getRows(userId)
      return rows.map((row) => ({
        createdAt: row.createdAt,
        enabled: row.enabled,
        headers: row.headers.map(({ name }) => name),
        id: row.id,
        local: row.local,
        name: row.name,
        status: row.status,
        tools: (row.tools ?? []).map((tool) => ({
          name: getMcpToolName(rows, row.id, tool.name),
          readOnly: tool.readOnly,
          title: tool.title ?? tool.name,
        })),
        url: row.url,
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
