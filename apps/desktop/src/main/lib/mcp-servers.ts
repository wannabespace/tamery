import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import type { McpServerTool } from '@tamery/shared/mcp-servers'
import {
  describeMcpFailure,
  getMcpCallArguments,
  isLoopbackUrl,
  limitMcpResponses,
  listMcpServerTools,
  MAX_MCP_SERVERS,
  MCP_ARGS_CHARS,
  MCP_SERVER_NAME_CHARS,
  toMcpToolResult,
} from '@tamery/shared/mcp-servers'
import { Duration, Effect, Schema } from 'effect'
import { app } from 'electron'
import { v7 } from 'uuid'

import { McpServerFailed } from '../errors'
import { createPrivateStore } from './private-store'

interface LocalServer {
  enabled: boolean
  id: string
  name: string
  url: string
}

const store = createPrivateStore<{ servers: LocalServer[] }>({
  defaults: { servers: [] },
  name: 'mcp-servers',
})

const CALL_TIMEOUT = Duration.minutes(2)
const LIST_TIMEOUT = Duration.seconds(10)

const ServerId = Schema.String.check(Schema.isUUID(7))

const refused = () =>
  new McpServerFailed({ message: 'Tamery refused this MCP server request.' })

const decode = <S extends Schema.Top>(schema: S, input: unknown) =>
  Schema.decodeUnknownEffect(schema)(input).pipe(Effect.mapError(refused))

const decodeAdd = Schema.Struct({
  name: Schema.Trim.check(
    Schema.isNonEmpty(),
    Schema.isMaxLength(MCP_SERVER_NAME_CHARS)
  ),
  url: Schema.Trim.check(Schema.makeFilter(isLoopbackUrl)),
})

const decodeCall = Schema.Struct({
  args: Schema.Unknown,
  serverId: ServerId,
  tool: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
})

const decodeEnabled = Schema.Struct({
  enabled: Schema.Boolean,
  id: ServerId,
})

const getServers = () => store.get('servers')

const setServers = (update: (servers: LocalServer[]) => LocalServer[]) =>
  store.set('servers', update(getServers()))

const withClient = <A>(
  server: LocalServer,
  timeout: Duration.Duration,
  work: (client: Client, signal: AbortSignal) => Promise<A>
) =>
  Effect.tryPromise(async (signal) => {
    const [{ Client: McpClient }, { StreamableHTTPClientTransport }] =
      await Promise.all([
        import('@modelcontextprotocol/sdk/client/index.js'),
        import('@modelcontextprotocol/sdk/client/streamableHttp.js'),
      ])
    const client = new McpClient({ name: 'Tamery', version: app.getVersion() })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(server.url), {
        fetch: limitMcpResponses((input, init) =>
          fetch(input, {
            ...init,
            redirect: 'error',
            signal: init?.signal
              ? AbortSignal.any([init.signal, signal])
              : signal,
          })
        ),
      }),
      { signal }
    )
    try {
      return await work(client, signal)
    } finally {
      await client.close()
    }
  }).pipe(
    Effect.timeout(timeout),
    Effect.mapError(
      (failure) => new McpServerFailed({ message: describeMcpFailure(failure) })
    )
  )

/** WARN(security): Main owns the servers on this computer: a window names one by id and never hands main an address or a header. */
export const mcpServers = {
  add: (input: { name: string; url: string }) =>
    Effect.gen(function* add() {
      const server = yield* decode(decodeAdd, input)
      if (getServers().length >= MAX_MCP_SERVERS) {
        return yield* new McpServerFailed({
          message:
            'This computer holds as many MCP servers as it can. Remove one first.',
        })
      }
      const id = v7()
      setServers((servers) => [...servers, { ...server, enabled: true, id }])
      return id
    }),
  call: (input: { args: unknown; serverId: string; tool: string }) =>
    Effect.gen(function* call() {
      const { args, serverId, tool } = yield* decode(decodeCall, input)
      const server = getServers().find(
        ({ enabled, id, url }) =>
          id === serverId && enabled && isLoopbackUrl(url)
      )
      if (!server) {
        return yield* new McpServerFailed({
          message: 'This MCP server is off or no longer on this computer.',
        })
      }
      const callArgs = getMcpCallArguments(args)
      if (JSON.stringify(callArgs).length > MCP_ARGS_CHARS) {
        return yield* new McpServerFailed({
          message: 'The tool call is too large to send.',
        })
      }
      return yield* withClient(server, CALL_TIMEOUT, async (client, signal) => {
        const result = await client.callTool(
          { arguments: callArgs, name: tool },
          undefined,
          { signal, timeout: Duration.toMillis(CALL_TIMEOUT) }
        )
        return toMcpToolResult(
          'toolResult' in result
            ? { structuredContent: { toolResult: result.toolResult } }
            : result
        )
      })
    }),
  list: () =>
    getServers().map(({ enabled, id, name, url }) => ({
      enabled,
      id,
      name,
      url,
    })),
  remove: (id: string) =>
    Effect.gen(function* remove() {
      const serverId = yield* decode(ServerId, id)
      setServers((servers) =>
        servers.filter((server) => server.id !== serverId)
      )
    }),
  setEnabled: (input: { enabled: boolean; id: string }) =>
    Effect.gen(function* setEnabled() {
      const { enabled, id } = yield* decode(decodeEnabled, input)
      setServers((servers) =>
        servers.map((server) =>
          server.id === id ? { ...server, enabled } : server
        )
      )
    }),
  /** WARN(contract): `null` tools means the server did not answer; the turn still goes without them. */
  tools: () =>
    Effect.forEach(
      getServers().filter(({ enabled, url }) => enabled && isLoopbackUrl(url)),
      (server) =>
        withClient(server, LIST_TIMEOUT, (client, signal) =>
          Effect.runPromise(listMcpServerTools(client, signal))
        ).pipe(
          Effect.orElseSucceed((): McpServerTool[] | null => null),
          Effect.map((tools) => ({
            name: server.name,
            serverId: server.id,
            tools,
          }))
        ),
      { concurrency: 'unbounded' }
    ),
}
