import { homedir } from 'node:os'

import type {
  RequestPermissionRequest,
  SessionUpdate,
} from '@agentclientprotocol/sdk'
import type { AgentReport } from '@tamery/shared/ai/agent-report'
import { AGENT_BUSY_ERROR } from '@tamery/shared/ai/provider'
import { silently, toError } from '@tamery/shared/utils'
import {
  Cause,
  Clock,
  Context,
  Deferred,
  Duration,
  Effect,
  Exit,
  Fiber,
  FiberMap,
  Layer,
  RcMap,
} from 'effect'
import { SecureRandom } from 'effect/crypto'
import type { IpcMainInvokeEvent, WebContents } from 'electron'

import { AcpFailed, AgentSignedOut, isAuthRequired } from '../errors'
import { Mcp } from '../mcp/mcp'
import { readShellEnv } from '../shell-env'
import type { AcpAgent } from './acp-agents'
import {
  agentFolder,
  confirmNewAgent,
  findAgent,
  listAgents,
  presetAgent,
  rememberPresets,
  removeAgent,
  saveAgent,
} from './acp-agents'
import { getCodexFailure } from './acp-codex-failure'
import { unavailablePresets } from './acp-detect'
import { agentLimits, getLimitSource, saveUsageLimits } from './acp-limits'
import { permissionOutcome } from './acp-permission'
import { getPlanLimit } from './acp-plan-limit'
import type { Decide, Send, Watched } from './acp-session'
import { openAcpSession } from './acp-session'

export interface AcpPrompt {
  agentId: string
  chatId: string
  fresh: boolean
  history: string | null
  text: string
}

export type AcpAnswer =
  | { kind: 'answered'; report: AgentReport }
  | { kind: 'failed'; message: string }
  | { kind: 'limited'; resetsAt: number | null }

const IDLE_TIME = '30 minutes'
const CANCEL_TIME = '10 seconds'
const CHECK_TIME = '3 minutes'
const LIMITS_TIME = '1 minute'
// WARN(sync): The updates `@tamery/ai/agent/acp-chunks` renders; the window holds back the last text among them, so any other must not reach it.
const SHOWN_UPDATES = new Set<SessionUpdate['sessionUpdate']>([
  'agent_message_chunk',
  'agent_thought_chunk',
  'plan',
  'tool_call',
  'tool_call_update',
])
const STOPPED: AcpAnswer = { kind: 'answered', report: {} }

const answersWithin = (agent: AcpAgent, duration: Duration.Input) =>
  Effect.timeoutOrElse({
    duration,
    orElse: () =>
      Effect.fail(new AcpFailed({ message: `${agent.name} did not answer.` })),
  })

const make = Effect.gen(function* makeAcp() {
  yield* Effect.sync(rememberPresets)
  const mcp = yield* Mcp
  const [shellEnv, forgetShellEnv] = yield* Effect.cachedInvalidateWithTTL(
    readShellEnv(),
    Duration.infinity
  )
  const running = yield* FiberMap.make<string>()
  const asks = new Map<
    string,
    { answer: Deferred.Deferred<boolean>; chatId: string }
  >()

  const confirmHere = (chatId: string, id: string, signal: AbortSignal) =>
    Effect.gen(function* awaitConfirmation() {
      const answer = yield* Deferred.make<boolean>()
      const onAbort = () => Deferred.doneUnsafe(answer, Exit.succeed(false))
      asks.set(id, { answer, chatId })
      signal.addEventListener('abort', onAbort, { once: true })
      return yield* Deferred.await(answer).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            asks.delete(id)
            signal.removeEventListener('abort', onAbort)
          })
        )
      )
    })

  const ask = (
    watched: Watched | null,
    chatId: string | null,
    params: RequestPermissionRequest,
    signal: AbortSignal
  ) =>
    Effect.gen(function* askPermission() {
      if (!watched || chatId === null) {
        return { outcome: permissionOutcome(params.options, false) }
      }
      const id = SecureRandom.uuidV7Unsafe()
      const { toolCall } = params
      watched.send({ id, kind: 'permission', toolCall })
      const approved = yield* watched.decide
        ? watched.decide(toolCall, signal)
        : confirmHere(chatId, id, signal)
      watched.send({
        approved,
        id,
        kind: 'decision',
        toolCallId: toolCall.toolCallId,
      })
      return { outcome: permissionOutcome(params.options, approved) }
    })

  const openSession = openAcpSession({ ask, mcp, shellEnv })
  const openUnwatched = (agent: AcpAgent) =>
    openSession(agent, null, { folder: homedir(), remote: false })
  const sessions = yield* RcMap.make({
    idleTimeToLive: IDLE_TIME,
    lookup: ({
      agentId,
      chatId,
      ...place
    }: {
      agentId: string
      chatId: string
      folder: string
      remote: boolean
    }) =>
      findAgent(agentId).pipe(
        Effect.andThen((agent) => openSession(agent, chatId, place))
      ),
  })

  const checkAndSave = (agent: AcpAgent) =>
    openUnwatched(agent).pipe(
      Effect.scoped,
      answersWithin(agent, CHECK_TIME),
      Effect.catchTag('AgentSignedOut', () =>
        Effect.fail(
          new AcpFailed({
            message: `${agent.name} isn’t signed in. Sign in once with its own tool in a terminal, then add it again.`,
          })
        )
      ),
      Effect.andThen(Effect.sync(() => saveAgent(agent)))
    )

  const decline = (chatId: string) =>
    Effect.forEach(
      [...asks.values()].filter((pending) => pending.chatId === chatId),
      ({ answer }) => Deferred.succeed(answer, false),
      { discard: true }
    )

  const cancel = (chatId: string) => FiberMap.remove(running, chatId)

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

  const runTurn = Effect.fn(function* runTurn(
    prompt: AcpPrompt,
    sender: WebContents | undefined,
    watched: Watched
  ) {
    const remote = watched.decide !== null
    // WARN(security): Turns from another device get sessions of their own, in the agent folder; this window's chats start at home as before.
    const key = {
      agentId: prompt.agentId,
      chatId: prompt.chatId,
      folder: remote ? yield* agentFolder.get : homedir(),
      remote,
    }
    const leave = () => Effect.runFork(cancel(prompt.chatId))
    const leaveOnNavigation = (
      details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>
    ) => {
      if (details.isMainFrame && !details.isSameDocument) {
        leave()
      }
    }
    const run = Effect.gen(function* runPrompt() {
      // WARN(race): Listen before the agent starts, which takes minutes while `npx` downloads it: a window closed meanwhile must still stop the turn.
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
      if (sender?.isDestroyed()) {
        return STOPPED
      }
      if (prompt.fresh) {
        yield* RcMap.invalidate(sessions, key)
      }
      const agent = yield* findAgent(prompt.agentId)
      const isOpen = yield* RcMap.has(sessions, key)
      const {
        cancel: notifyCancel,
        report,
        session,
        watch,
      } = yield* RcMap.get(sessions, key)
      yield* watch(watched)
      // WARN(race): A read a Stop interrupts still takes the agent's next message, so the drain must take that same read or the stop it holds is lost.
      let reading: ReturnType<typeof session.nextUpdate> | null = null
      const nextUpdate = Effect.tryPromise({
        catch: (cause) => cause,
        try: () => (reading ??= session.nextUpdate()),
      }).pipe(
        Effect.onExit((exit) =>
          Exit.hasInterrupts(exit)
            ? Effect.void
            : Effect.sync(() => {
                reading = null
              })
        )
      )
      // WARN(race): A stopped turn still streams until the agent's stop; reading it here keeps those updates out of the chat's next turn.
      const drain = nextUpdate.pipe(
        Effect.repeat({ until: (message) => message.kind === 'stop' }),
        Effect.timeout(CANCEL_TIME),
        Effect.catch(() => RcMap.invalidate(sessions, key))
      )
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          void silently(() =>
            session.prompt(
              isOpen || !prompt.history
                ? prompt.text
                : `${prompt.history}\n\n${prompt.text}`
            )
          )
        }),
        (_, exit) =>
          Exit.isSuccess(exit)
            ? Effect.void
            : decline(prompt.chatId).pipe(
                Effect.andThen(Effect.promise(notifyCancel)),
                Effect.andThen(drain)
              )
      )
      const shown = {
        last: null as SessionUpdate | null,
        sawMessageId: false,
      }
      for (;;) {
        const message = yield* nextUpdate.pipe(
          Effect.catch((error) => {
            const limit = getPlanLimit(error)
            if (limit) {
              return Effect.succeed(limit)
            }
            return Effect.fail(
              isAuthRequired(error)
                ? new AgentSignedOut()
                : new AcpFailed({
                    message: toError(error).message.replace(
                      /^Internal error: /u,
                      ''
                    ),
                  })
            )
          })
        )
        if (message.kind === 'limited') {
          return message
        }
        if (message.kind === 'stop') {
          const failure = getCodexFailure(agent, prompt.text, shown)
          if (failure) {
            return { kind: 'failed' as const, message: failure }
          }
          return {
            kind: 'answered' as const,
            report: report.finish(message.response),
          }
        }
        report.read(message.update)
        if (message.update.sessionUpdate === 'usage_update') {
          saveUsageLimits(prompt.agentId, message.update._meta)
          continue
        }
        if (!SHOWN_UPDATES.has(message.update.sessionUpdate)) {
          continue
        }
        shown.last = message.update
        shown.sawMessageId ||=
          message.update.sessionUpdate === 'agent_message_chunk' &&
          !!message.update.messageId
        watched.send({ kind: 'update', update: message.update })
      }
    }).pipe(
      Effect.scoped,
      Effect.tapError(() => RcMap.invalidate(sessions, key))
    )
    // WARN(race): One turn per chat: a second one would split the session's updates and lose the first turn's permission asks.
    if (yield* FiberMap.has(running, prompt.chatId)) {
      return yield* new AcpFailed({ message: AGENT_BUSY_ERROR })
    }
    const fiber = yield* FiberMap.run(running, prompt.chatId, run, {
      onlyIfMissing: true,
    })
    return yield* Fiber.join(fiber).pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.succeed(STOPPED)
          : Effect.failCause(cause)
      )
    )
  })

  return {
    add: Effect.fn(function* add(
      input: Omit<AcpAgent, 'id' | 'preset'>,
      event?: IpcMainInvokeEvent
    ) {
      const agent = yield* confirmNewAgent(input, event)
      return agent && (yield* checkAndSave(agent))
    }),
    addPreset: (id: string) => Effect.flatMap(presetAgent(id), checkAndSave),
    agents: listAgents,
    answer: ({ approved, id }: { approved: boolean; id: string }) => {
      const pending = asks.get(id)
      return pending
        ? Deferred.succeed(pending.answer, approved)
        : Effect.succeed(false)
    },
    cancel,
    close: (chatId: string) =>
      Effect.andThen(
        cancel(chatId),
        close((key) => key.chatId === chatId)
      ),
    forgetLimits: () => Effect.sync(agentLimits.clear),
    limits: (agentId: string) => Effect.sync(() => agentLimits.get(agentId)),
    detect: Effect.fn(function* detect(reread: boolean) {
      if (reread) {
        yield* forgetShellEnv
      }
      return yield* unavailablePresets(yield* shellEnv)
    }),
    prompt: (prompt: AcpPrompt, event?: IpcMainInvokeEvent) =>
      runTurn(prompt, event?.sender, {
        decide: null,
        send: (acpEvent) => {
          if (event && !event.sender.isDestroyed()) {
            event.sender.send('acp.event', {
              chatId: prompt.chatId,
              event: acpEvent,
            })
          }
        },
      }),
    /** WARN(security): A turn from another device: every ask is decided by `decide` in main, never by that device. */
    remote: (prompt: AcpPrompt, send: Send, decide: Decide) =>
      runTurn(prompt, undefined, { decide, send }),
    refreshLimits: Effect.fn(function* refreshLimits(agentId: string) {
      const agent = yield* findAgent(agentId)
      const source = getLimitSource(agent)
      if (!source) {
        return []
      }
      const answer = yield* openUnwatched(agent).pipe(
        Effect.andThen(({ session }) =>
          Effect.tryPromise({
            catch: (cause) =>
              new AcpFailed({ message: toError(cause).message }),
            try: () => {
              const text = session.readText()
              void silently(() => session.prompt(source.command))
              return text
            },
          })
        ),
        Effect.scoped,
        answersWithin(agent, LIMITS_TIME)
      )
      const limits = source.read(answer, yield* Clock.currentTimeMillis)
      if (limits.length === 0) {
        return yield* new AcpFailed({
          message: `${agent.name} told no limits.`,
        })
      }
      agentLimits.save(agentId, limits)
      return agentLimits.get(agentId)
    }),
    remove: Effect.fn(function* remove(agentId: string) {
      removeAgent(agentId)
      agentLimits.forget(agentId)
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
