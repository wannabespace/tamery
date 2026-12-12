import { once } from 'node:events'
import { Readable, Writable } from 'node:stream'

import type {
  RequestPermissionRequest,
  RequestPermissionResponse,
} from '@agentclientprotocol/sdk'
import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import { silently } from '@tamery/shared/utils'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { app } from 'electron'

import { AcpFailed, AgentSignedOut, isAuthRequired } from '../errors'
import type { Mcp } from '../mcp/mcp'
import type { DecideWrite } from '../mcp/mcp-token'
import { lendToken } from '../mcp/mcp-token'
import type { AcpAgent } from './acp-agents'
import { spawnAgent } from './acp-agents'
import { createAgentReport } from './acp-report'

export type Send = (event: AcpEvent) => void

/** WARN(security): A turn from another device decides its asks here, in main, never there. */
export type Decide = (
  toolCall: RequestPermissionRequest['toolCall'],
  signal: AbortSignal
) => Effect.Effect<boolean>

export interface Watched {
  decide: Decide | null
  send: Send
}

type Ask = (
  watched: Watched | null,
  chatId: string | null,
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
  Effect.fn(function* openSession(
    agent: AcpAgent,
    chatId: string | null,
    { folder, remote }: { folder: string; remote: boolean }
  ) {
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
          const running = spawnAgent(agent, env, folder)
          return { child: running, crashed: once(running, 'error') }
        },
      }),
      ({ child: running }) => Effect.sync(() => running.kill())
    )
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString()}`.slice(-STDERR_TAIL)
    })
    let watched: Watched | null = null
    // WARN(security): A session for turns from another device never runs a write on "ask" without main's box, even between its turns.
    const decideWrite: DecideWrite | null = remote
      ? ({ connection, statement }, signal) =>
          watched?.decide
            ? watched.decide(
                {
                  content: [
                    {
                      content: { text: statement, type: 'text' },
                      type: 'content',
                    },
                  ],
                  kind: 'execute',
                  title: `change ${connection}`,
                  toolCallId: SecureRandom.uuidV7Unsafe(),
                },
                signal
              )
            : Effect.succeed(false)
      : null
    const connection = yield* Effect.acquireRelease(
      Effect.sync(() =>
        acp
          .client({ name: 'Tamery' })
          .onRequest(
            acp.methods.client.session.requestPermission,
            ({ params, signal }) =>
              Effect.runPromise(ask(watched, chatId, params, signal))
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
    // WARN(security): A session asking only for limits (no chat) gets no database tools, should a command turn into a prompt.
    const mcpServers =
      chatId !== null &&
      server.state === 'running' &&
      agentCapabilities?.mcpCapabilities?.http
        ? [
            {
              headers: [
                {
                  name: 'Authorization',
                  value: `Bearer ${yield* lendToken(decideWrite)}`,
                },
              ],
              name: 'tamery',
              type: 'http' as const,
              url: server.url,
            },
          ]
        : []
    const session = yield* Effect.acquireRelease(
      Effect.tryPromise({
        catch: (cause) =>
          isAuthRequired(cause) ? new AgentSignedOut() : failed(),
        try: () =>
          connection.agent
            .buildSession({
              // WARN(contract): A session that is no chat stays out of Claude Code's own history.
              ...(chatId === null && {
                _meta: { claudeCode: { options: { persistSession: false } } },
              }),
              cwd: folder,
              mcpServers,
            })
            .start(),
      }).pipe(
        Effect.timeoutOrElse({
          duration: START_TIME,
          orElse: () => Effect.fail(failed()),
        })
      ),
      (open) => Effect.sync(() => open.dispose()),
      // WARN(engine): An acquire cannot be interrupted otherwise, so no timeout or Stop would end an agent that hangs here.
      { interruptible: true }
    )
    return {
      cancel: () =>
        silently(() =>
          connection.agent.notify(acp.methods.agent.session.cancel, {
            sessionId: session.sessionId,
          })
        ),
      report: createAgentReport(session.newSessionResponse.configOptions),
      session,
      watch: (turn: Watched) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            watched = turn
          }),
          () =>
            Effect.sync(() => {
              watched = null
            })
        ),
    }
  })
