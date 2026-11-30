import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import process from 'node:process'
import { Readable, Writable } from 'node:stream'

import type {
  RequestPermissionRequest,
  SessionUpdate,
} from '@agentclientprotocol/sdk'
import { silently, toError } from '@tamery/shared/utils'
import { Context, Deferred, Effect, Exit, Layer, RcMap } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'
import { app, BrowserWindow, dialog } from 'electron'
import { v7 } from 'uuid'

import { AcpFailed } from '../errors'
import { permissionOutcome } from './acp-permission'
import { Mcp } from './mcp'
import { createPrivateStore } from './private-store'

export interface AcpAgent {
  args: string[]
  command: string
  id: string
  name: string
}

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
  text: string
}

/** WARN: Code execution on this computer: the list never leaves this device and changes only through `add`'s native confirmation. */
const store = createPrivateStore<{ agents: AcpAgent[] }>({
  defaults: { agents: [] },
  name: 'acp-agents',
})

const IDLE_TIME = '30 minutes'
const START_TIME = '2 minutes'
const STDERR_TAIL = 2000

interface Turn {
  cancel: () => Promise<void>
  send: (event: AcpEvent) => void
}

const spawnAgent = (agent: AcpAgent) => {
  // WARN: An app opened from the Dock inherits no shell PATH, so `npx` and `node` resolve only through the user's login shell.
  const [file, args] =
    process.platform === 'win32'
      ? [agent.command, agent.args]
      : [
          process.env.SHELL || '/bin/sh',
          ['-lc', 'exec "$0" "$@"', agent.command, ...agent.args],
        ]
  return spawn(file, args, {
    cwd: homedir(),
    env: Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) => !key.startsWith('ELECTRON_')
      )
    ),
    stdio: 'pipe',
  })
}

const confirmAgent = (
  agent: Omit<AcpAgent, 'id'>,
  event?: IpcMainInvokeEvent
) =>
  Effect.promise(() => {
    const parent =
      (event && BrowserWindow.fromWebContents(event.sender)) ??
      BrowserWindow.getAllWindows()[0]
    const options = {
      buttons: ['Cancel', 'Add Agent'],
      cancelId: 0,
      defaultId: 0,
      detail: `Tamery runs this command on this computer, with access to your files and credentials, whenever you chat with ${agent.name}:\n\n${[agent.command, ...agent.args].join(' ')}`,
      message: `Add ${agent.name}?`,
      type: 'question' as const,
    }
    return parent
      ? dialog.showMessageBox(parent, options)
      : dialog.showMessageBox(options)
  }).pipe(Effect.map(({ response }) => response === 1))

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
      asks.set(id, { answer, chatId })
      signal.addEventListener('abort', () =>
        Deferred.doneUnsafe(answer, Exit.succeed(false))
      )
      turn.send({ id, kind: 'permission', toolCall: params.toolCall })
      const approved = yield* Deferred.await(answer).pipe(
        Effect.ensuring(Effect.sync(() => asks.delete(id)))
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
      const agent = store.get('agents').find(({ id }) => id === agentId)
      if (!agent) {
        return yield* new AcpFailed({
          message: 'This agent is no longer in Settings → Agents.',
        })
      }
      const acp = yield* Effect.promise(
        () => import('@agentclientprotocol/sdk')
      )
      const child = yield* Effect.acquireRelease(
        Effect.sync(() => spawnAgent(agent)),
        (running) => Effect.sync(() => running.kill())
      )
      let stderr = ''
      child.stderr.on('data', (chunk: Buffer) => {
        stderr = `${stderr}${chunk.toString()}`.slice(-STDERR_TAIL)
      })
      const failed = () =>
        new AcpFailed({
          message: stderr.trim()
            ? `${agent.name} did not start: ${stderr.trim()}`
            : `${agent.name} did not start. Check its command in Settings → Agents.`,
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
          connection.agent.request(acp.methods.agent.initialize, {
            clientCapabilities: {},
            clientInfo: { name: 'Tamery', version: app.getVersion() },
            protocolVersion: acp.PROTOCOL_VERSION,
          }),
      }).pipe(Effect.timeout(START_TIME), Effect.mapError(failed))
      const server = mcp.status()
      const session = yield* Effect.acquireRelease(
        Effect.tryPromise({
          catch: failed,
          try: () =>
            connection.agent
              .buildSession({
                cwd: homedir(),
                mcpServers:
                  server.state === 'running' &&
                  agentCapabilities?.mcpCapabilities?.http
                    ? [
                        {
                          headers: [
                            {
                              name: 'Authorization',
                              value: `Bearer ${server.token}`,
                            },
                          ],
                          name: 'tamery',
                          type: 'http',
                          url: server.url,
                        },
                      ]
                    : [],
              })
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

  return {
    add: Effect.fn(function* add(
      agent: Omit<AcpAgent, 'id'>,
      event?: IpcMainInvokeEvent
    ) {
      if (!(yield* confirmAgent(agent, event))) {
        return null
      }
      store.set('agents', [...store.get('agents'), { ...agent, id: v7() }])
      return store.get('agents')
    }),
    agents: () => store.get('agents'),
    answer: ({ approved, id }: { approved: boolean; id: string }) => {
      const pending = asks.get(id)
      return pending ? Deferred.succeed(pending.answer, approved) : Effect.void
    },
    cancel,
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
      return Effect.gen(function* runPrompt() {
        const { cancel: stop, session } = yield* RcMap.get(sessions, key)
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
        turns.set(prompt.chatId, {
          cancel: stop,
          send: (acpEvent) => {
            if (sender && !sender.isDestroyed()) {
              sender.send('acp.event', {
                chatId: prompt.chatId,
                event: acpEvent,
              })
            }
          },
        })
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
          turns.get(prompt.chatId)?.send({
            kind: 'update',
            update: message.update,
          })
        }
      }).pipe(
        Effect.scoped,
        Effect.tapError(() => RcMap.invalidate(sessions, key)),
        Effect.ensuring(
          Effect.andThen(
            decline(prompt.chatId),
            Effect.sync(() => turns.delete(prompt.chatId))
          )
        )
      )
    },
    remove: Effect.fn(function* remove(agentId: string) {
      store.set(
        'agents',
        store.get('agents').filter(({ id }) => id !== agentId)
      )
      const keys = yield* RcMap.keys(sessions)
      yield* Effect.forEach(
        [...keys].filter((key) => key.agentId === agentId),
        (key) => RcMap.invalidate(sessions, key),
        { discard: true }
      )
      return store.get('agents')
    }),
  }
})

export class Acp extends Context.Service<Acp, Effect.Success<typeof make>>()(
  'desktop/Acp'
) {
  static readonly layer = Layer.effect(this, make)
}
