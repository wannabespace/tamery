import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import {
  AGENT_BUSY_ERROR,
  AGENT_SIGNED_OUT_ERROR,
} from '@tamery/shared/ai/provider'
import type {
  RemoteAgentAnswer,
  RemoteAgentItem,
  RemoteAgentPrompt,
} from '@tamery/shared/ai/remote-agent'
import { AgentsOff } from '@tamery/shared/errors/machine'
import { redactSecrets } from '@tamery/shared/telemetry/sanitize-log'
import type { Cause } from 'effect'
import { Context, Effect, FiberMap, Layer, Queue, Result, Stream } from 'effect'
import { SecureRandom } from 'effect/crypto'
import type { MessageBoxOptions } from 'electron'
import { app, BrowserWindow, dialog } from 'electron'

import { createPrivateStore } from '../keys/private-store'
import { Acp } from './acp'
import type { AcpAnswer } from './acp'
import { agentFolder, listAgents } from './acp-agents'
import type { Decide } from './acp-session'

const ASK_TIME = '2 minutes'
const DETAIL_LENGTH = 600

/** WARN(contract): On by default, so an agent added here answers on the user's other devices; Settings → AI turns it off. */
const store = createPrivateStore<{ hosting: boolean }>({
  defaults: { hosting: true },
  name: 'agent-host',
})

export interface AgentHostStatus {
  active: number
  folder: string
  hosting: boolean
}

const getSaid = (
  item: NonNullable<Parameters<Decide>[0]['content']>[number]
): string | [] => {
  if (item.type === 'diff') {
    return item.path
  }
  return item.type === 'content' && item.content.type === 'text'
    ? item.content.text
    : []
}

const getDetail = (toolCall: Parameters<Decide>[0], from: string): string => {
  const said = (toolCall.content ?? [])
    .flatMap(getSaid)
    .join('\n')
    .slice(0, DETAIL_LENGTH)
  return [said, `Asked from ${from}, reaching this computer through Tamery.`]
    .filter(Boolean)
    .join('\n\n')
}

/** WARN(security): The only answer a turn from another device gets: a box in main defaulting to Don’t Allow, declined when nobody answers or no window can show it. */
const askHere =
  (agentName: string, from: string): Decide =>
  (toolCall, signal) =>
    Effect.suspend(() => {
      const parent =
        BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
      // WARN(engine): macOS runs a box without a parent synchronously, blocking main and ignoring `signal`.
      if (!parent) {
        return Effect.succeed(false)
      }
      parent.show()
      app.focus({ steal: true })
      return Effect.promise((interrupted) =>
        dialog.showMessageBox(parent, {
          buttons: ['Don’t Allow', 'Allow'],
          cancelId: 0,
          defaultId: 0,
          detail: getDetail(toolCall, from),
          message: `Allow ${agentName} to ${toolCall.title ?? 'use a tool'}?`,
          signal: AbortSignal.any([signal, interrupted]),
          type: 'question',
        } satisfies MessageBoxOptions)
      ).pipe(Effect.map(({ response }) => response === 1))
    }).pipe(
      Effect.timeoutOrElse({
        duration: ASK_TIME,
        orElse: () => Effect.succeed(false),
      })
    )

const KEPT_FAILURES = new Set([AGENT_BUSY_ERROR, AGENT_SIGNED_OUT_ERROR])

/** WARN(security): A failure's own text can carry the agent's stderr, with tokens or paths, so another device gets only Tamery's words. */
const toRemoteAnswer = (
  agentName: string,
  reply: Result.Result<AcpAnswer, { message: string }>
): RemoteAgentAnswer => {
  if (Result.isSuccess(reply)) {
    return reply.success
  }
  const { message } = reply.failure
  return {
    kind: 'failed',
    message: KEPT_FAILURES.has(message)
      ? message
      : `${agentName} failed. Open Tamery on the computer running it to see why.`,
  }
}

const make = Effect.gen(function* makeAgentHost() {
  const acp = yield* Acp
  const turns = yield* FiberMap.make<string>()
  let active = 0

  const getStatus = (): AgentHostStatus => ({
    active,
    folder: agentFolder.path(),
    hosting: store.get('hosting'),
  })

  const publish = () => {
    const status = getStatus()
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send('agentHost.status', status)
    }
    return status
  }

  const runTurn = (
    prompt: RemoteAgentPrompt,
    from: string,
    items: Queue.Queue<RemoteAgentItem, Cause.Done>
  ) => {
    const agentName =
      listAgents().find(({ id }) => id === prompt.agentId)?.name ?? 'Your agent'
    // WARN(cast): `AcpEvent` updates are ACP's own JSON objects, which the wire carries as records.
    const send = (event: AcpEvent) =>
      Queue.offerUnsafe(items, {
        event: event as Extract<RemoteAgentItem, { kind: 'event' }>['event'],
        kind: 'event',
      })
    return acp.remote(prompt, send, askHere(agentName, from)).pipe(
      Effect.onInterrupt(() => acp.cancel(prompt.chatId)),
      Effect.result,
      Effect.tap((reply) =>
        Result.isFailure(reply)
          ? Effect.logWarning('A turn from another device failed', {
              agentId: prompt.agentId,
              message: redactSecrets(reply.failure.message),
            })
          : Effect.void
      ),
      Effect.andThen((reply) =>
        Queue.offer(items, {
          answer: toRemoteAnswer(agentName, reply),
          kind: 'answer',
        })
      ),
      Effect.ensuring(
        Effect.andThen(
          Queue.end(items),
          Effect.sync(() => {
            active -= 1
            publish()
          })
        )
      )
    )
  }

  return {
    list: Effect.sync(() =>
      store.get('hosting') ? listAgents().map(({ id }) => id) : null
    ),
    pickFolder: Effect.fn(function* pickFolder() {
      const parent =
        BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
      const options = {
        buttonLabel: 'Use Folder',
        defaultPath: agentFolder.path(),
        message: 'Agents start their chats in this folder.',
        properties: ['openDirectory', 'createDirectory'],
      } satisfies Electron.OpenDialogOptions
      const picked = yield* Effect.promise(() =>
        parent
          ? dialog.showOpenDialog(parent, options)
          : dialog.showOpenDialog(options)
      )
      const [folder] = picked.filePaths
      if (!picked.canceled && folder) {
        agentFolder.set(folder)
      }
      return publish()
    }),
    run: (
      prompt: RemoteAgentPrompt,
      from: string
    ): Stream.Stream<RemoteAgentItem, AgentsOff> =>
      Stream.unwrap(
        Effect.gen(function* run() {
          if (!store.get('hosting')) {
            return Stream.fail(new AgentsOff())
          }
          const id = SecureRandom.uuidV7Unsafe()
          const items = yield* Queue.unbounded<RemoteAgentItem, Cause.Done>()
          active += 1
          publish()
          yield* FiberMap.run(turns, id, runTurn(prompt, from, items))
          yield* Effect.addFinalizer(() => FiberMap.remove(turns, id))
          return Stream.fromQueue(items)
        })
      ),
    /** WARN(security): Turning it off stops every turn another device started here, not only the next ones. */
    setHosting: Effect.fn(function* setHosting(hosting: boolean) {
      store.set('hosting', hosting)
      if (!hosting) {
        yield* FiberMap.clear(turns)
      }
      return publish()
    }),
    status: () => Effect.sync(getStatus),
  }
})

export class AgentHost extends Context.Service<
  AgentHost,
  Effect.Success<typeof make>
>()('desktop/AgentHost') {
  static readonly layer = Layer.effect(this, make)
}
