import type { RequestPermissionRequest } from '@agentclientprotocol/sdk'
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
  Option,
  RcMap,
  Schema,
} from 'effect'
import { SecureRandom } from 'effect/crypto'
import type { IpcMainInvokeEvent } from 'electron'

import { AcpFailed, AgentSignedOut, isAuthRequired } from '../errors'
import { createPrivateStore } from '../keys/private-store'
import { Mcp } from '../mcp/mcp'
import type { AcpAgent } from './acp-agents'
import {
  confirmNewAgent,
  listAgents,
  presetAgent,
  readShellEnv,
  removeAgent,
  saveAgent,
} from './acp-agents'
import { unavailablePresets } from './acp-detect'
import { permissionOutcome } from './acp-permission'
import type { Send } from './acp-session'
import { openAcpSession } from './acp-session'

export interface AcpPrompt {
  agentId: string
  chatId: string
  fresh: boolean
  text: string
}

const IDLE_TIME = '30 minutes'
const CANCEL_TIME = '10 seconds'
const CHECK_TIME = '3 minutes'

const AcpLimit = Schema.Struct({
  // WARN(engine): Seconds a `Date` can hold, or formatting the reset throws a RangeError in the picker.
  resetsAt: Schema.Finite.check(
    Schema.isBetween({ maximum: 8.64e12, minimum: 0 })
  ),
  utilization: Schema.Finite,
})

const AcpLimits = Schema.Struct({
  five_hour: Schema.optionalKey(AcpLimit),
  seven_day: Schema.optionalKey(AcpLimit),
  seven_day_opus: Schema.optionalKey(AcpLimit),
  seven_day_sonnet: Schema.optionalKey(AcpLimit),
})

// WARN(contract): ACP has no plan limits: only Claude Code's adapter sends them, in a usage update's `_meta` during a turn, so they are as of its last answer.
const readLimits = Schema.decodeUnknownOption(
  Schema.Struct({
    '_claude/rateLimit': Schema.Struct({ unifiedWindows: AcpLimits }),
  })
)

// WARN(contract): Kept on disk so the picker shows an agent's limits after a restart, before its next answer.
const limitsStore = createPrivateStore<{
  limits: Record<string, typeof AcpLimits.Type>
}>({ defaults: { limits: {} }, name: 'acp-limits' })

const setLimits = (agentId: string, value?: typeof AcpLimits.Type) => {
  const { [agentId]: _, ...rest } = limitsStore.get('limits')
  limitsStore.set('limits', value ? { ...rest, [agentId]: value } : rest)
}

const make = Effect.gen(function* makeAcp() {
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

  const ask = (
    send: Send | null,
    chatId: string,
    params: RequestPermissionRequest,
    signal: AbortSignal
  ) =>
    Effect.gen(function* askPermission() {
      if (!send) {
        return { outcome: permissionOutcome(params.options, false) }
      }
      const id = SecureRandom.uuidV7Unsafe()
      const answer = yield* Deferred.make<boolean>()
      const onAbort = () => Deferred.doneUnsafe(answer, Exit.succeed(false))
      asks.set(id, { answer, chatId })
      signal.addEventListener('abort', onAbort, { once: true })
      send({ id, kind: 'permission', toolCall: params.toolCall })
      const approved = yield* Deferred.await(answer).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            asks.delete(id)
            signal.removeEventListener('abort', onAbort)
          })
        )
      )
      send({
        approved,
        id,
        kind: 'decision',
        toolCallId: params.toolCall.toolCallId,
      })
      return { outcome: permissionOutcome(params.options, approved) }
    })

  const openSession = openAcpSession({ ask, mcp, shellEnv })
  const sessions = yield* RcMap.make({
    idleTimeToLive: IDLE_TIME,
    lookup: ({ agentId, chatId }: { agentId: string; chatId: string }) => {
      const agent = listAgents().find(({ id }) => id === agentId)
      return agent
        ? openSession(agent, chatId)
        : Effect.fail(
            new AcpFailed({
              message: 'This agent is no longer in Settings → AI.',
            })
          )
    },
  })

  const checkAndSave = (agent: AcpAgent) =>
    openSession(agent, '').pipe(
      Effect.scoped,
      Effect.timeoutOrElse({
        duration: CHECK_TIME,
        orElse: () =>
          Effect.fail(
            new AcpFailed({ message: `${agent.name} did not answer.` })
          ),
      }),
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

  return {
    add: Effect.fn(function* add(
      input: Omit<AcpAgent, 'id'>,
      event?: IpcMainInvokeEvent
    ) {
      const agent = yield* confirmNewAgent(input, event)
      return agent && (yield* checkAndSave(agent))
    }),
    addPreset: (id: string) => Effect.flatMap(presetAgent(id), checkAndSave),
    agents: listAgents,
    answer: ({ approved, id }: { approved: boolean; id: string }) => {
      const pending = asks.get(id)
      return pending ? Deferred.succeed(pending.answer, approved) : Effect.void
    },
    cancel,
    close: (chatId: string) =>
      Effect.andThen(
        cancel(chatId),
        close((key) => key.chatId === chatId)
      ),
    forgetLimits: () => Effect.sync(() => limitsStore.clear()),
    limits: Effect.fn(function* agentLimits(agentId: string) {
      const now = yield* Clock.currentTimeMillis
      return Object.fromEntries(
        Object.entries(limitsStore.get('limits')[agentId] ?? {}).filter(
          ([, limit]) => limit.resetsAt * 1000 > now
        )
      )
    }),
    detect: Effect.fn(function* detect(reread: boolean) {
      if (reread) {
        yield* forgetShellEnv
      }
      return yield* unavailablePresets(yield* shellEnv)
    }),
    prompt: Effect.fn(function* promptAgent(
      prompt: AcpPrompt,
      event?: IpcMainInvokeEvent
    ) {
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
      const send: Send = (acpEvent) => {
        if (sender && !sender.isDestroyed()) {
          sender.send('acp.event', { chatId: prompt.chatId, event: acpEvent })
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
          return 'cancelled' as const
        }
        if (prompt.fresh) {
          yield* RcMap.invalidate(sessions, key)
        }
        const {
          cancel: notifyCancel,
          session,
          watch,
        } = yield* RcMap.get(sessions, key)
        yield* watch(send)
        // WARN(race): A stopped turn still streams until the agent's stop; reading it here keeps those updates out of the chat's next turn.
        const drain = Effect.tryPromise(() => session.nextUpdate()).pipe(
          Effect.repeat({ until: (message) => message.kind === 'stop' }),
          Effect.timeout(CANCEL_TIME),
          Effect.catch(() => RcMap.invalidate(sessions, key))
        )
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            void silently(() => session.prompt(prompt.text))
          }),
          (_, exit) =>
            Exit.isSuccess(exit)
              ? Effect.void
              : decline(prompt.chatId).pipe(
                  Effect.andThen(Effect.promise(notifyCancel)),
                  Effect.andThen(drain)
                )
        )
        for (;;) {
          const message = yield* Effect.tryPromise({
            catch: (cause) =>
              isAuthRequired(cause)
                ? new AgentSignedOut()
                : new AcpFailed({ message: toError(cause).message }),
            try: () => session.nextUpdate(),
          })
          if (message.kind === 'stop') {
            return message.stopReason
          }
          if (message.update.sessionUpdate === 'usage_update') {
            const read = readLimits(message.update._meta)
            if (Option.isSome(read)) {
              // WARN(contract): An update carries only some windows; replacing the stored ones would drop the rest from the picker.
              setLimits(prompt.agentId, {
                ...limitsStore.get('limits')[prompt.agentId],
                ...read.value['_claude/rateLimit'].unifiedWindows,
              })
            }
          }
          send({ kind: 'update', update: message.update })
        }
      }).pipe(
        Effect.scoped,
        Effect.tapError(() => RcMap.invalidate(sessions, key))
      )
      // WARN(race): One turn per chat: a second one would split the session's updates and lose the first turn's permission asks.
      if (yield* FiberMap.has(running, prompt.chatId)) {
        return yield* new AcpFailed({
          message: 'This chat is already answering in another window.',
        })
      }
      const fiber = yield* FiberMap.run(running, prompt.chatId, run, {
        onlyIfMissing: true,
      })
      return yield* Fiber.join(fiber).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.succeed('cancelled' as const)
            : Effect.failCause(cause)
        )
      )
    }),
    remove: Effect.fn(function* remove(agentId: string) {
      removeAgent(agentId)
      setLimits(agentId)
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
