import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import {
  ASK_DETAILS_LIMIT,
  describeAsk,
  toolKind,
} from '@tamery/ai/agent/acp-chunks'
import {
  AGENT_BUSY_ERROR,
  AGENT_SIGNED_OUT_ERROR,
} from '@tamery/shared/ai/provider'
import type {
  RemoteAgentAnswer,
  RemoteAgentItem,
  RemoteAgentPrompt,
} from '@tamery/shared/ai/remote-agent'
import { REMOTE_MESSAGE_LENGTH } from '@tamery/shared/ai/remote-agent'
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
const QUIET_MINUTES = 10
// WARN(sync): With `BATCH_WITHIN` in apps/cli/src/machine/link.ts, keeps every turn's pushes under the user's `PushMachineRelay` limit.
const MAX_TURNS = 3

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

export interface AgentAskDecided {
  approved: boolean
  kind: string
}

const toWindows = (channel: string, payload: unknown) => {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(channel, payload)
  }
}

const getParent = () =>
  BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]

/** WARN(security): A turn from another device is answered only here, Don’t Allow by default; declined unanswered, windowless, ended or too long to show. */
const askHere =
  (agentName: string, from: string, stopped: AbortSignal): Decide =>
  (toolCall, signal) =>
    Effect.suspend(() => {
      const asked = describeAsk(toolCall)
      const parent = getParent()
      // WARN(engine): macOS runs a box without a parent synchronously, blocking main and ignoring `signal`.
      if (!parent || stopped.aborted || asked.length > ASK_DETAILS_LIMIT) {
        return Effect.succeed(false)
      }
      parent.show()
      app.focus({ steal: true })
      return Effect.promise(async (interrupted) => {
        const ended = AbortSignal.any([signal, stopped, interrupted])
        const { response } = await dialog.showMessageBox(parent, {
          buttons: ['Don’t Allow', 'Allow'],
          cancelId: 0,
          defaultId: 0,
          detail: [
            asked,
            `Asked from ${from}, reaching this computer through Tamery.`,
          ]
            .filter(Boolean)
            .join('\n\n'),
          message: `Allow ${agentName} to ${toolCall.title ?? 'use a tool'}?`,
          signal: ended,
          type: 'question',
        } satisfies MessageBoxOptions)
        const approved = response === 1
        if (!ended.aborted) {
          toWindows('agentHost.decided', {
            approved,
            kind: toolKind(toolCall.kind) ?? 'other',
          } satisfies AgentAskDecided)
        }
        return approved
      })
    }).pipe(
      Effect.timeoutOrElse({
        duration: ASK_TIME,
        orElse: () => Effect.succeed(false),
      })
    )

const confirm = (
  options: Pick<MessageBoxOptions, 'detail' | 'message'> & { allow: string }
) =>
  Effect.suspend(() => {
    const parent = getParent()
    if (!parent) {
      return Effect.succeed(false)
    }
    parent.show()
    app.focus({ steal: true })
    return Effect.promise((signal) =>
      dialog.showMessageBox(parent, {
        buttons: ['Don’t Allow', options.allow],
        cancelId: 0,
        defaultId: 0,
        detail: options.detail,
        message: options.message,
        signal,
        type: 'question',
      } satisfies MessageBoxOptions)
    ).pipe(Effect.map(({ response }) => response === 1))
  })

const confirmHosting = confirm({
  allow: 'Turn On',
  detail:
    'Tamery on the web and your other computers that this one lets use its agents can then chat with agents added here. Every Allow is still asked here.',
  message: 'Let your other devices chat with agents on this computer?',
})

const KEPT_FAILURES = new Set([AGENT_BUSY_ERROR, AGENT_SIGNED_OUT_ERROR])

const failed = (message: string): RemoteAgentItem => ({
  answer: { kind: 'failed', message },
  kind: 'answer',
})

/** WARN(security): A failure's own text can carry the agent's stderr, with tokens or paths, so another device gets only Tamery's words. */
const toRemoteAnswer = (
  agentName: string,
  reply: Result.Result<AcpAnswer, { message: string }>
): RemoteAgentAnswer => {
  if (Result.isSuccess(reply)) {
    return reply.success.kind === 'failed'
      ? {
          kind: 'failed',
          message: reply.success.message.slice(0, REMOTE_MESSAGE_LENGTH),
        }
      : reply.success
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
    toWindows('agentHost.status', status)
    return status
  }

  const runTurn = ({
    agentName,
    from,
    items,
    prompt,
  }: {
    agentName: string
    from: string
    items: Queue.Queue<RemoteAgentItem, Cause.Done>
    prompt: RemoteAgentPrompt
  }) => {
    const stopped = new AbortController()
    // WARN(cast): `AcpEvent` updates are ACP's own JSON objects, which the wire carries as records.
    const send = (event: AcpEvent) =>
      Queue.offerUnsafe(items, {
        event: event as Extract<RemoteAgentItem, { kind: 'event' }>['event'],
        kind: 'event',
      })
    return acp
      .remote(prompt, send, askHere(agentName, from, stopped.signal))
      .pipe(
        // WARN(race): Close its open box before ACP's stop, which waits for the agent: an Allow meanwhile would still run the tool.
        Effect.onInterrupt(() =>
          Effect.andThen(
            Effect.sync(() => stopped.abort()),
            acp.cancel(prompt.chatId)
          )
        ),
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
              stopped.abort()
              active -= 1
              publish()
            })
          )
        )
      )
  }

  return {
    /** WARN(security): A pairing gets agents only through this box or the pairing box's own checkbox, never with its queries. */
    allowDevice: (from: string) =>
      confirm({
        allow: 'Allow',
        detail: `It reaches this computer through Tamery. Agents added here run as you, so they can reach your files; every Allow they ask is still asked here.`,
        message: `Let ${from} chat with agents on this computer?`,
      }),
    list: Effect.sync(() =>
      store.get('hosting') ? listAgents().map(({ id }) => id) : null
    ),
    pickFolder: Effect.fn(function* pickFolder() {
      const parent = getParent()
      const options = {
        buttonLabel: 'Use Folder',
        defaultPath: agentFolder.path(),
        message: 'Agents start chats from your other devices in this folder.',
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
          if (active >= MAX_TURNS) {
            return Stream.make(
              failed(
                `That computer is already answering ${MAX_TURNS} chats from your other devices. Send this again when one of them ends.`
              )
            )
          }
          active += 1
          publish()
          const agentName =
            listAgents().find(({ id }) => id === prompt.agentId)?.name ??
            'Your agent'
          const id = SecureRandom.uuidV7Unsafe()
          const items = yield* Queue.unbounded<RemoteAgentItem, Cause.Done>()
          yield* FiberMap.run(
            turns,
            id,
            runTurn({ agentName, from, items, prompt })
          )
          yield* Effect.addFinalizer(() => FiberMap.remove(turns, id))
          // WARN(security): A relay that never passes the other device's Stop, or an agent that hangs while the link's heartbeat goes on, still ends here.
          return Stream.fromQueue(items).pipe(
            Stream.timeoutOrElse({
              duration: `${QUIET_MINUTES} minutes`,
              orElse: () =>
                Stream.make(
                  failed(
                    `${agentName} sent nothing for ${QUIET_MINUTES} minutes, so the computer running it stopped it.`
                  )
                ),
            })
          )
        })
      ),
    /** WARN(security): Turning it off stops every turn another device started here, not only the next ones; turning it back on is asked in main. */
    setHosting: Effect.fn(function* setHosting(hosting: boolean) {
      if (hosting && !store.get('hosting') && !(yield* confirmHosting)) {
        return publish()
      }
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
