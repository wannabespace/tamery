import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer, Server } from 'node:http'
import { json } from 'node:stream/consumers'

import type { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { Implementation } from '@modelcontextprotocol/sdk/types.js'
import type { McpAccess, McpClient, McpStatus } from '@tamery/shared/ai/mcp'
import { DEFAULT_MCP_ACCESS } from '@tamery/shared/ai/mcp'
import { LOOPBACK_HOST, PORTS } from '@tamery/shared/net/ports'
import { sanitizeLogData } from '@tamery/shared/telemetry/sanitize-log'
import { omit, toError } from '@tamery/shared/utils'
import { hasErrnoCode } from '@tamery/shared/utils/errno'
import { Context, Effect, Layer, Result, ScopedRef, Semaphore } from 'effect'

import { AgentActivity } from '../agents/agent-activity'
import { createPrivateStore } from '../keys/private-store'
import { getDecideWrite, isAuthorized, newToken } from './mcp-token'

const store = createPrivateStore<{
  access: Record<string, McpAccess>
  clients: Record<string, Omit<McpClient, 'name'>>
  enabled: boolean
  token: string
}>({
  defaults: {
    access: {},
    clients: {},
    enabled: true,
    token: newToken(),
  },
  name: 'mcp',
})

const connectionAccess = () => store.get('access')

const SESSION_IDLE_MS = 30 * 60 * 1000

interface Session {
  authorization: string | undefined
  client: Implementation
  lastSeenAt: number
  transport: StreamableHTTPServerTransport
}

const sessions = new Map<string, Session>()

const closeSessions = (seenBefore = Infinity) => {
  for (const [sessionId, { lastSeenAt, transport }] of sessions) {
    if (lastSeenAt < seenBefore) {
      void transport.close()
      sessions.delete(sessionId)
    }
  }
}

const jsonRpcError = (res: ServerResponse, status: number, message: string) => {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(
    JSON.stringify({
      error: { code: -32_000, message },
      id: null,
      jsonrpc: '2.0',
    })
  )
}

type RecordCall = AgentActivity['Service']['recordMcp']

const handle = async (
  req: IncomingMessage,
  res: ServerResponse,
  recordCall: RecordCall
) => {
  if (req.url !== '/mcp') {
    res.writeHead(404).end()
    return
  }
  if (!LOOPBACK_HOST.test(req.headers.host ?? '')) {
    res.writeHead(403).end()
    return
  }
  if (!isAuthorized(req.headers.authorization, store.get('token'))) {
    res.writeHead(401).end()
    return
  }
  const sdk = await Effect.runPromise(
    Effect.tryPromise(() =>
      Promise.all([
        import('@modelcontextprotocol/sdk/server/streamableHttp.js'),
        import('@modelcontextprotocol/sdk/types.js'),
        import('./mcp-tools'),
      ])
    ).pipe(Effect.result)
  )
  if (Result.isFailure(sdk)) {
    console.error('[MCP]', sanitizeLogData(sdk.failure.cause))
    jsonRpcError(res, 500, 'Internal error')
    return
  }
  const [
    { StreamableHTTPServerTransport },
    { isInitializeRequest, isJSONRPCRequest },
    { createMcpServer },
  ] = sdk.success
  const parsed = await Effect.runPromise(
    Effect.tryPromise(() =>
      req.method === 'POST' ? json(req) : Promise.resolve()
    ).pipe(Effect.result)
  )
  if (Result.isFailure(parsed)) {
    jsonRpcError(res, 400, 'Parse error: Invalid JSON')
    return
  }
  const body = parsed.success
  const sessionId = req.headers['mcp-session-id']
  const now = Date.now()
  let session: Session | undefined
  if (sessionId === undefined) {
    if (!isInitializeRequest(body)) {
      jsonRpcError(res, 400, 'Bad Request: No valid session ID provided')
      return
    }
    closeSessions(now - SESSION_IDLE_MS)
    const opened: Session = {
      authorization: req.headers.authorization,
      client: body.params.clientInfo,
      lastSeenAt: now,
      transport: new StreamableHTTPServerTransport({
        enableJsonResponse: true,
        onsessionclosed: (id) => {
          sessions.delete(id)
        },
        onsessioninitialized: (id) => {
          sessions.set(id, opened)
        },
        sessionIdGenerator: randomUUID,
      }),
    }
    await createMcpServer({
      access: connectionAccess,
      decideWrite: getDecideWrite(req.headers.authorization),
      record: (call) => recordCall(call, opened.client.name),
    }).connect(opened.transport)
    session = opened
  } else {
    session = sessions.get(String(sessionId))
    // WARN(security): A session keeps the token that opened it: another one must not take over its way of approving writes.
    if (!session || session.authorization !== req.headers.authorization) {
      jsonRpcError(res, 404, 'Session not found')
      return
    }
    session.lastSeenAt = now
  }
  const { client, transport } = session
  store.set('clients', {
    ...store.get('clients'),
    [client.name]: { lastSeenAt: now, version: client.version },
  })
  // WARN(engine): The SDK aborts a tool call only on `notifications/cancelled`, which a client that drops the HTTP request never sends.
  const requestIds = [body]
    .flat()
    .flatMap((message) => (isJSONRPCRequest(message) ? [message.id] : []))
  res.on('close', () => {
    if (res.writableFinished) {
      return
    }
    for (const requestId of requestIds) {
      transport.onmessage?.({
        jsonrpc: '2.0',
        method: 'notifications/cancelled',
        params: { reason: 'The client disconnected.', requestId },
      })
    }
  })
  const handled = await Effect.runPromise(
    Effect.tryPromise(() => transport.handleRequest(req, res, body)).pipe(
      Effect.result
    )
  )
  if (Result.isFailure(handled)) {
    console.error('[MCP]', sanitizeLogData(handled.failure.cause))
    res.destroy()
  }
}

const listen = Effect.fn(function* listen(recordCall: RecordCall) {
  return yield* Effect.acquireRelease(
    Effect.tryPromise({
      catch: toError,
      try: async () => {
        const listening = createServer((req, res) =>
          handle(req, res, recordCall)
        ).listen(PORTS.MCP, '127.0.0.1')
        await once(listening, 'listening')
        return listening
      },
    }),
    (listening) =>
      Effect.sync(() => {
        closeSessions()
        listening.closeAllConnections()
        listening.close()
      })
  ).pipe(
    Effect.catch((error) =>
      Effect.sync(() => {
        // WARN(security): Whatever holds the port may have the token from an agent's config, and one that took it and left would keep it valid.
        if (hasErrnoCode(error, 'EADDRINUSE')) {
          store.set('token', newToken())
        }
        return error
      })
    )
  )
})

const toStatus = (server: Server | Error | null): McpStatus => {
  if (server instanceof Error) {
    const portTaken = hasErrnoCode(server, 'EADDRINUSE')
    return {
      error: portTaken
        ? `The server could not start because port ${PORTS.MCP} is taken, most likely by another copy of Tamery. Quit it, then turn the server off and on again and add Tamery to your agents again: the access token has changed.`
        : `The server could not start: ${server.message}`,
      state: 'failed',
    }
  }
  if (server) {
    return {
      state: 'running',
      token: store.get('token'),
      url: `http://127.0.0.1:${PORTS.MCP}/mcp`,
    }
  }
  return { state: 'off' }
}

const clients = (): McpClient[] =>
  Object.entries(store.get('clients'))
    .map(([name, client]) => ({ ...client, name }))
    .toSorted((a, b) => b.lastSeenAt - a.lastSeenAt)

const make = Effect.gen(function* makeMcp() {
  const agentActivity = yield* AgentActivity
  const server = yield* ScopedRef.make<Server | Error | null>(() => null)
  const status = () => toStatus(ScopedRef.getUnsafe(server))
  /** WARN(race): The `instanceof Server` check runs outside `ScopedRef.set`'s lock, so two starts at once would both listen and rotate the token. */
  const turn = yield* Semaphore.make(1)

  const start = turn.withPermit(
    Effect.suspend(() =>
      ScopedRef.getUnsafe(server) instanceof Server
        ? Effect.void
        : ScopedRef.set(server, listen(agentActivity.recordMcp))
    )
  )

  const setEnabled = Effect.fn(function* setEnabled(enabled: boolean) {
    store.set('enabled', enabled)
    yield* enabled
      ? start
      : turn.withPermit(ScopedRef.set(server, Effect.succeed(null)))
    return status()
  })

  return {
    clients,
    connectionAccess,
    forgetClient: (name: string) => {
      store.set('clients', omit(store.get('clients'), [name]))
      return clients()
    },
    regenerateToken: () => {
      store.set('token', newToken())
      store.set('clients', {})
      closeSessions()
      return status()
    },
    restore: Effect.suspend(() => (store.get('enabled') ? start : Effect.void)),
    setAccess: ({
      access,
      connectionId,
    }: {
      access: McpAccess
      connectionId: string
    }) => {
      const { [connectionId]: _previous, ...others } = store.get('access')
      store.set(
        'access',
        access === DEFAULT_MCP_ACCESS
          ? others
          : { ...others, [connectionId]: access }
      )
      return connectionAccess()
    },
    setEnabled,
    status,
  }
})

export class Mcp extends Context.Service<Mcp, Effect.Success<typeof make>>()(
  'desktop/Mcp'
) {
  static readonly layer = Layer.effect(this, make)
}
