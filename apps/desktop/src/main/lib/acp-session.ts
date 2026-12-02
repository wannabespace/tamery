import { once } from 'node:events'
import { homedir } from 'node:os'
import { Readable, Writable } from 'node:stream'

import type {
  RequestPermissionRequest,
  RequestPermissionResponse,
  SessionUpdate,
} from '@agentclientprotocol/sdk'
import type { McpServerHeader } from '@tamery/shared/mcp-servers'
import { silently } from '@tamery/shared/utils'
import { Effect } from 'effect'
import { app } from 'electron'

import { AcpFailed, AgentSignedOut, isAuthRequired } from '../errors'
import { listAgents, spawnAgent } from './acp-agents'
import type { Mcp } from './mcp'
import { lendToken } from './mcp-token'

export type AcpEvent =
  | { kind: 'update'; update: SessionUpdate }
  | {
      id: string
      kind: 'permission'
      toolCall: RequestPermissionRequest['toolCall']
    }
  | { approved: boolean; id: string; kind: 'decision'; toolCallId: string }

export type Send = (event: AcpEvent) => void

export interface AcpMcpServer {
  headers: McpServerHeader[]
  name: string
  url: string
}

type Ask = (
  send: Send | null,
  chatId: string,
  params: RequestPermissionRequest,
  signal: AbortSignal
) => Effect.Effect<RequestPermissionResponse>

const START_TIME = '2 minutes'
const STDERR_TAIL = 2000

export const openAcpSession = ({
  ask,
  mcp,
  shellEnv,
}: {
  ask: Ask
  mcp: Mcp['Service']
  shellEnv: Effect.Effect<NodeJS.ProcessEnv>
}) =>
  Effect.fn(function* openSession({
    agentId,
    chatId,
    mcpServers: apps,
  }: {
    agentId: string
    chatId: string
    mcpServers: readonly AcpMcpServer[]
  }) {
    const agent = listAgents().find(({ id }) => id === agentId)
    if (!agent) {
      return yield* new AcpFailed({
        message: 'This agent is no longer in Settings → AI.',
      })
    }
    const acp = yield* Effect.promise(() => import('@agentclientprotocol/sdk'))
    let stderr = ''
    const failed = () =>
      new AcpFailed({
        message: stderr.trim()
          ? `${agent.name} did not start: ${stderr.trim()}`
          : `${agent.name} did not start. Check its command in Settings → AI.`,
      })
    const env = yield* shellEnv
    // WARN(engine): A missing program emits 'error' on the next tick; listening in the same tick keeps it from crashing the main process.
    const { child, crashed } = yield* Effect.acquireRelease(
      Effect.try({
        catch: failed,
        try: () => {
          const running = spawnAgent(agent, env)
          return { child: running, crashed: once(running, 'error') }
        },
      }),
      ({ child: running }) => Effect.sync(() => running.kill())
    )
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString()}`.slice(-STDERR_TAIL)
    })
    let send: Send | null = null
    const connection = yield* Effect.acquireRelease(
      Effect.sync(() =>
        acp
          .client({ name: 'Tamery' })
          .onRequest(
            acp.methods.client.session.requestPermission,
            ({ params, signal }) =>
              Effect.runPromise(ask(send, chatId, params, signal))
          )
          .connect(
            acp.ndJsonStream(
              Writable.toWeb(child.stdin),
              // WARN(cast): Node types `toWeb` as a stream of `any`; a piped stdout only yields bytes.
              Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>
            )
          )
      ),
      (open) => Effect.sync(() => open.close())
    )
    const { agentCapabilities } = yield* Effect.tryPromise({
      catch: failed,
      try: () =>
        connection.agent.request(acp.methods.agent.initialize, {
          clientCapabilities: {},
          clientInfo: { name: 'Tamery', version: app.getVersion() },
          protocolVersion: acp.PROTOCOL_VERSION,
        }),
    }).pipe(
      Effect.raceFirst(
        Effect.promise(() => crashed).pipe(
          Effect.andThen(() => Effect.fail(failed()))
        )
      ),
      Effect.timeout(START_TIME),
      Effect.mapError(failed)
    )
    const server = mcp.status()
    const mcpServers = agentCapabilities?.mcpCapabilities?.http
      ? [
          ...(server.state === 'running'
            ? [
                {
                  headers: [
                    {
                      name: 'Authorization',
                      value: `Bearer ${yield* lendToken}`,
                    },
                  ],
                  name: 'tamery',
                  url: server.url,
                },
              ]
            : []),
          ...apps.map(({ headers, name, url }) => ({
            headers: [...headers],
            name,
            url,
          })),
        ].map((entry) => ({ ...entry, type: 'http' as const }))
      : []
    const session = yield* Effect.acquireRelease(
      Effect.tryPromise({
        catch: (cause) =>
          isAuthRequired(cause) ? new AgentSignedOut() : failed(),
        try: () =>
          connection.agent.buildSession({ cwd: homedir(), mcpServers }).start(),
      }),
      (open) => Effect.sync(() => open.dispose())
    )
    return {
      cancel: () =>
        silently(() =>
          connection.agent.notify(acp.methods.agent.session.cancel, {
            sessionId: session.sessionId,
          })
        ),
      session,
      watch: (turnSend: Send) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            send = turnSend
          }),
          () =>
            Effect.sync(() => {
              send = null
            })
        ),
    }
  })
