import { once } from 'node:events'
import { homedir } from 'node:os'
import { Readable, Writable } from 'node:stream'

import type {
  RequestPermissionRequest,
  SessionUpdate,
} from '@agentclientprotocol/sdk'
import { silently, toError } from '@tamery/shared/utils'
import { Context, Deferred, Effect, Exit, Layer, RcMap } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'
import { app } from 'electron'
import { v7 } from 'uuid'

import { AcpFailed } from '../errors'
import { addAgent, listAgents, removeAgent, spawnAgent } from './acp-agents'
import { permissionOutcome } from './acp-permission'
import { Mcp } from './mcp'
import { lendToken } from './mcp-token'

export type AcpEvent =
  | { kind: 'update'; update: SessionUpdate }
  | {
      id: string
      kind: 'permission'
      toolCall: RequestPermissionRequest['toolCall']
    }
  | { approved: boolean; id: string; kind: 'decision'; toolCallId: string }

export interface AcpPrompt {
  agentId: string
  chatId: string
  fresh: boolean
  text: string
}

const IDLE_TIME = '30 minutes'
const START_TIME = '2 minutes'
const STDERR_TAIL = 2000

interface Turn {
  cancel: () => Promise<void>
  send: (event: AcpEvent) => void
}

const make = Effect.gen(function* makeAcp() {
  const mcp = yield* Mcp
  const turns = new Map<string, Turn>()
  const asks = new Map<
    string,
    { answer: Deferred.Deferred<boolean>; chatId: string }
  >()

  const ask = (
    chatId: string,
    params: RequestPermissionRequest,
    signal: AbortSignal
  ) =>
    Effect.gen(function* askPermission() {
      const turn = turns.get(chatId)
      if (!turn) {
        return { outcome: permissionOutcome(params.options, false) }
      }
      const id = v7()
      const answer = yield* Deferred.make<boolean>()
      const onAbort = () => Deferred.doneUnsafe(answer, Exit.succeed(false))
      asks.set(id, { answer, chatId })
      signal.addEventListener('abort', onAbort, { once: true })
      turn.send({ id, kind: 'permission', toolCall: params.toolCall })
      const approved = yield* Deferred.await(answer).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            asks.delete(id)
            signal.removeEventListener('abort', onAbort)
          })
        )
      )
      turn.send({
        approved,
        id,
        kind: 'decision',
        toolCallId: params.toolCall.toolCallId,
      })
      return { outcome: permissionOutcome(params.options, approved) }
    })

  const sessions = yield* RcMap.make({
    idleTimeToLive: IDLE_TIME,
    lookup: Effect.fn(function* openSession({
      agentId,
      chatId,
    }: {
      agentId: string
      chatId: string
    }) {
      const agent = listAgents().find(({ id }) => id === agentId)
      if (!agent) {
        return yield* new AcpFailed({
          message: 'This agent is no longer in Settings → Agents.',
        })
      }
      const acp = yield* Effect.promise(
        () => import('@agentclientprotocol/sdk')
      )
      let stderr = ''
      const failed = () =>
        new AcpFailed({
          message: stderr.trim()
            ? `${agent.name} did not start: ${stderr.trim()}`
            : `${agent.name} did not start. Check its command in Settings → Agents.`,
        })
      // WARN: A missing program emits 'error' on the next tick; listening in the same tick keeps it from crashing the main process.
      const { child, crashed } = yield* Effect.acquireRelease(
        Effect.try({
          catch: failed,
          try: () => {
            const running = spawnAgent(agent)
            return { child: running, crashed: once(running, 'error') }
          },
        }),
        ({ child: running }) => Effect.sync(() => running.kill())
      )
      child.stderr.on('data', (chunk: Buffer) => {
        stderr = `${stderr}${chunk.toString()}`.slice(-STDERR_TAIL)
      })
      const connection = yield* Effect.acquireRelease(
        Effect.sync(() =>
          acp
            .client({ name: 'Tamery' })
            .onRequest(
              acp.methods.client.session.requestPermission,
              ({ params, signal }) =>
                Effect.runPromise(ask(chatId, params, signal))
            )
            .connect(
              acp.ndJsonStream(
                Writable.toWeb(child.stdin),
                // WARN: Node types `toWeb` as a stream of `any`; a piped stdout only yields bytes.
                Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>
              )
            )
        ),
        (open) => Effect.sync(() => open.close())
      )
      const { agentCapabilities } = yield* Effect.tryPromise({
        catch: failed,
        try: () =>
          Promise.race([
            connection.agent.request(acp.methods.agent.initialize, {
              clientCapabilities: {},
              clientInfo: { name: 'Tamery', version: app.getVersion() },
              protocolVersion: acp.PROTOCOL_VERSION,
            }),
            crashed.then(([error]) => {
              throw error
            }),
          ]),
      }).pipe(Effect.timeout(START_TIME), Effect.mapError(failed))
      const server = mcp.status()
      const mcpServers =
        server.state === 'running' && agentCapabilities?.mcpCapabilities?.http
          ? [
              {
                headers: [
                  {
                    name: 'Authorization',
                    value: `Bearer ${yield* lendToken}`,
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
          catch: failed,
          try: () =>
            connection.agent
              .buildSession({ cwd: homedir(), mcpServers })
              .start(),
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
      }
    }),
  })

  const decline = (chatId: string) =>
    Effect.forEach(
      [...asks.values()].filter((pending) => pending.chatId === chatId),
      ({ answer }) => Deferred.succeed(answer, false),
      { discard: true }
    )

  const cancel = (chatId: string) =>
    Effect.andThen(
      decline(chatId),
      Effect.sync(() => turns.get(chatId)?.cancel())
    )

  const close = Effect.fn(function* close(
    matches: (key: { agentId: string; chatId: string }) => boolean
  ) {
    const keys = yield* RcMap.keys(sessions)
    yield* Effect.forEach(
      [...keys].filter(matches),
      (key) => RcMap.invalidate(sessions, key),
      { discard: true }
    )
  })

  return {
    add: addAgent,
    agents: listAgents,
    answer: ({ approved, id }: { approved: boolean; id: string }) => {
      const pending = asks.get(id)
      return pending ? Deferred.succeed(pending.answer, approved) : Effect.void
    },
    cancel,
    close: (chatId: string) => close((key) => key.chatId === chatId),
    prompt: (prompt: AcpPrompt, event?: IpcMainInvokeEvent) => {
      const key = { agentId: prompt.agentId, chatId: prompt.chatId }
      const sender = event?.sender
      const leave = () => Effect.runFork(cancel(prompt.chatId))
      const leaveOnNavigation = (
        details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>
      ) => {
        if (details.isMainFrame && !details.isSameDocument) {
          leave()
        }
      }
      let stop: Turn['cancel'] | null = null
      const turn: Turn = {
        cancel: () => stop?.() ?? Promise.resolve(),
        send: (acpEvent) => {
          if (sender && !sender.isDestroyed()) {
            sender.send('acp.event', { chatId: prompt.chatId, event: acpEvent })
          }
        },
      }
      const run = Effect.gen(function* runPrompt() {
        if (prompt.fresh) {
          yield* RcMap.invalidate(sessions, key)
        }
        const opened = yield* RcMap.get(sessions, key)
        stop = opened.cancel
        const { session } = opened
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            sender?.once('destroyed', leave)
            sender?.on('did-start-navigation', leaveOnNavigation)
          }),
          () =>
            Effect.sync(() => {
              sender?.off('destroyed', leave)
              sender?.off('did-start-navigation', leaveOnNavigation)
            })
        )
        void silently(() => session.prompt(prompt.text))
        for (;;) {
          const message = yield* Effect.tryPromise({
            catch: (cause) =>
              new AcpFailed({ message: toError(cause).message }),
            try: () => session.nextUpdate(),
          })
          if (message.kind === 'stop') {
            return message.stopReason
          }
          turn.send({ kind: 'update', update: message.update })
        }
      }).pipe(
        Effect.scoped,
        Effect.tapError(() => RcMap.invalidate(sessions, key))
      )
      // WARN: One turn per chat: a second one would split the session's updates and lose the first turn's permission asks.
      return Effect.acquireUseRelease(
        Effect.sync(
          () => !turns.has(prompt.chatId) && !!turns.set(prompt.chatId, turn)
        ),
        (owned) =>
          owned
            ? run
            : Effect.fail(
                new AcpFailed({
                  message: 'This chat is already answering in another window.',
                })
              ),
        (owned) =>
          owned
            ? Effect.andThen(
                decline(prompt.chatId),
                Effect.sync(() => turns.delete(prompt.chatId))
              )
            : Effect.void
      )
    },
    remove: Effect.fn(function* remove(agentId: string) {
      removeAgent(agentId)
      yield* close((key) => key.agentId === agentId)
      return listAgents()
    }),
  }
})

export class Acp extends Context.Service<Acp, Effect.Success<typeof make>>()(
  'desktop/Acp'
) {
  static readonly layer = Layer.effect(this, make)
}
