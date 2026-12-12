import { getAgentHistory, isAgentQuestion } from '@tamery/ai/agent/history'
import type { AppUIMessage } from '@tamery/ai/message'
import { mergeMessages } from '@tamery/ai/message'
import { AUTO_MODEL, servesModel } from '@tamery/ai/models/settings'
import type { ChatInstanceData, ChatInstanceHost } from '@tamery/chat/instance'
import { makeRemoteAgent } from '@tamery/chat/remote-agent'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'
import { toError } from '@tamery/shared/utils'
import type { ChatOnFinishCallback, UIMessageChunk } from 'ai'
import { Effect, Option, Stream } from 'effect'

import type { ApiClient } from '~/core/api/api'
import { queryClient } from '~/core/api/query-client'
import { machine } from '~/core/runtime/machine/machine'
import type { AppServices } from '~/core/runtime/runtime'
import { runtime } from '~/core/runtime/runtime'
import { refreshAi } from '~/core/settings/refresh-ai'
import type { AiProvider } from '~/core/user/ai-providers'
import {
  aiProvidersQueryOptions,
  isChatBlockError,
} from '~/core/user/ai-providers'
import { getLocalMcpTools } from '~/core/user/mcp-servers'

import type { FailedAgent } from '../agent/agent-transport'
import {
  getResetsAt,
  localAgent,
  saveAgentAnswer,
  sendToAgent,
} from '../agent/agent-transport'
import type { AgentPlace } from '../agent/agents'
import { AGENT_REACH_HINT, findAgentPlaces } from '../agent/agents'
import { AgentLimited, withFailedAgents } from '../agent/errors'
import { getFolder } from '../folder/folder'
import {
  getSkipped,
  learnReset,
  stopWaiting,
  waitForLimit,
  waitIfLimited,
} from '../limits/waits'
import { chatModelsQuery } from '../model/chat-models'
import { playChatSound } from '../sounds/sounds'
import { getTurnSound } from '../sounds/turn-sound'
import {
  approvalModeValue,
  chatModelOptionsValue,
  chatModelValue,
  chatProviderPinsValue,
  getPinnedProvider,
  unreadChatsValue,
} from '../stores'
import { pinnedProviderId } from './pinned-provider'
import { getStoredMessages } from './stored-messages'

const modelPick = (model = chatModelValue.get()) => ({
  ...chatModelOptionsValue.get()[model],
  model,
})

const STATUS_HOLD_MS = 60_000

// WARN(race): A failure this window saw routes the next turn at once: the server stores it in the background, and never Tamery's, whose status means credits.
const failedAt = new Map<string, number>()

// WARN(contract): A limit or silence skips a provider for a minute only: while an agent below answers, nothing else would retry it and clear its status.
const isDown = ({ id, kind, status, statusAt }: AiProvider) =>
  Date.now() - (failedAt.get(id) ?? Number.NEGATIVE_INFINITY) <
    STATUS_HOLD_MS ||
  (!!status &&
    (kind === 'tamery' ||
      status === 'invalid' ||
      !statusAt ||
      Date.now() - statusAt.getTime() < STATUS_HOLD_MS))

const leadingAgents = Effect.fn(function* leadingAgents(
  pick: string,
  chatId: string,
  message: AppUIMessage
) {
  // WARN(race): Every answer invalidates the list, so a failure recorded during the last turn routes this one; `'static'` would ignore that.
  const providers = yield* Effect.promise(() =>
    queryClient.query({
      ...aiProvidersQueryOptions,
      networkMode: 'always',
      staleTime: Number.POSITIVE_INFINITY,
    })
  )
  const pinned = getPinnedProvider(providers, chatId)
  const unreached = (reason: string) =>
    pinned?.kind === 'agent'
      ? Effect.fail(
          new PinnedProviderUnavailable({ message: `${pinned.name} ${reason}` })
        )
      : Effect.succeed([])
  if (!isAgentQuestion(message)) {
    return yield* unreached(
      'takes only typed messages. Use any provider for SQL you run, files, mentions or messages from other chats.'
    )
  }
  const places = yield* findAgentPlaces
  const local = providers.flatMap((provider) =>
    provider.kind === 'agent' &&
    provider.enabled &&
    (!pinned || pinned === provider) &&
    places.has(provider.agentId ?? '')
      ? [provider]
      : []
  )
  if (local.length === 0) {
    return yield* unreached(`is not reachable here. ${AGENT_REACH_HINT}`)
  }
  let picked: { provider: string } | undefined
  if (pick !== AUTO_MODEL) {
    const catalog = yield* Effect.tryPromise(() =>
      queryClient.query({
        ...chatModelsQuery([...places.keys()]),
        staleTime: 'static',
      })
    ).pipe(Effect.option)
    if (Option.isNone(catalog)) {
      return []
    }
    const model = catalog.value.models.find(({ series }) => series === pick)
    if (!model || !local.some((provider) => servesModel(provider, model))) {
      return yield* unreached(
        'does not run this model. Pick one it runs, or use any provider.'
      )
    }
    picked = model
  }
  const serves = (provider: AiProvider) =>
    !picked || servesModel(provider, picked)
  const server = pinned
    ? -1
    : providers.findIndex(
        (provider) =>
          provider.kind !== 'agent' &&
          provider.enabled &&
          !isDown(provider) &&
          serves(provider)
      )
  const leading = local.filter(
    (provider) =>
      serves(provider) &&
      (server === -1 || providers.indexOf(provider) < server)
  )
  const skipped = getSkipped(chatId)
  const free = leading.filter(({ id }) => !skipped.includes(id))
  const hasServer = providers.some(
    (provider) =>
      provider.kind !== 'agent' && provider.enabled && serves(provider)
  )
  return (pinned || (free.length === 0 && !hasServer) ? leading : free).map(
    (provider) => ({ place: places.get(provider.agentId ?? ''), provider })
  )
})

const runnerAt = (place: AgentPlace | undefined) =>
  place?.kind === 'machine'
    ? makeRemoteAgent((prompt) => machine.runAgent(place.pairing, prompt))
    : localAgent()

type FinishListener = Parameters<ChatOnFinishCallback<AppUIMessage>>[0]

const finishListeners = new Map<string, Set<(event: FinishListener) => void>>()

export const onChatFinish = (
  chatId: string,
  listener: (event: FinishListener) => void
) => {
  const listeners = finishListeners.get(chatId) ?? new Set()
  finishListeners.set(chatId, listeners.add(listener))
  return () => listeners.delete(listener)
}

const agentLimits = new Map<string, AgentLimited>()

export const chatInstanceHost = (
  data: ChatInstanceData
): Omit<ChatInstanceHost<AppServices>, 'runtime'> => ({
  local: async () => {
    const folder = await runtime.runPromise(
      getFolder(data.connectionResourceId)
    )
    return {
      commandShell: folder?.shell,
      hasFolder: !!folder,
      localTools: await getLocalMcpTools(),
    }
  },
  modelPick,
  onError: (error) => {
    if (isChatBlockError(error)) {
      void refreshAi()
    }
    if (error instanceof AgentLimited && !data.subagent) {
      agentLimits.set(data.chatId, error)
    }
  },
  onFinish: (event) => {
    void refreshAi()
    const agentLimit = agentLimits.get(data.chatId)
    agentLimits.delete(data.chatId)
    if (!data.subagent) {
      const paused = {
        chatId: data.chatId,
        connectionResourceId: data.connectionResourceId,
        pick: modelPick(data.model),
      }
      if (agentLimit) {
        waitForLimit(paused, {
          kind: 'agent',
          messages: event.messages,
          providerId: agentLimit.providerId,
          resetsAt: agentLimit.resetsAt,
        })
        if (agentLimit.resetsAt === null) {
          void Effect.runPromise(
            Effect.map(getResetsAt(agentLimit.agentId), (resetsAt) =>
              learnReset(data.chatId, agentLimit.providerId, resetsAt)
            )
          )
        }
      } else {
        waitIfLimited(paused, event)
      }
    }
    if (!data.subagent && !event.isAbort) {
      unreadChatsValue.set((ids) => [...new Set([...ids, data.chatId])])
    }
    const sound = getTurnSound({
      ...event,
      approvalMode: approvalModeValue.get(),
      isSubagent: !!data.subagent,
    })
    if (sound) {
      Effect.runFork(playChatSound(sound))
    }
    for (const listener of finishListeners.get(data.chatId) ?? []) {
      listener(event)
    }
    const provider = event.message.metadata?.provider
    if (provider) {
      failedAt.delete(provider.id)
    }
    for (const failed of event.message.metadata?.failedProviders ?? []) {
      if (failed.status) {
        failedAt.set(failed.id, Date.now())
      }
    }
    const question = event.messages.at(-2)
    if (
      provider?.kind === 'agent' &&
      question &&
      event.message.role === 'assistant' &&
      event.message.parts.length > 0
    ) {
      // WARN(race): Saving the answer clears the agent's failure on the server, so the providers are read again only after it.
      void runtime.runPromise(
        saveAgentAnswer({
          chatId: data.chatId,
          connectionResourceId: data.connectionResourceId,
          messages: [question, event.message],
          provider,
        }).pipe(Effect.andThen(Effect.promise(refreshAi)))
      )
    }
  },
  providerId: () =>
    pinnedProviderId(data.subagent?.parentChatId ?? data.chatId),
  send: ({
    abortSignal,
    messageId,
    messages,
    pick,
    resumeOf,
    stream,
    trigger,
  }) => {
    const message = messages.at(-1)
    if (!message || data.subagent) {
      return stream()
    }
    if (!resumeOf) {
      stopWaiting(data.chatId)
    }
    return Effect.gen(function* send() {
      const agents = yield* leadingAgents(pick.model, data.chatId, message)
      const tryFrom = (
        index: number,
        failedProviders: FailedAgent[]
      ): Effect.Effect<ReadableStream<UIMessageChunk>, unknown, ApiClient> => {
        const agent = agents[index]
        const runner = runnerAt(agent?.place)
        const provider = agent?.provider
        return provider && runner
          ? sendToAgent({
              abortSignal,
              chatId: data.chatId,
              connectionResourceId: data.connectionResourceId,
              failedProviders,
              fallBack: (failure, failed) =>
                provider.id === chatProviderPinsValue.get()[data.chatId]
                  ? Effect.fail(
                      new PinnedProviderUnavailable({
                        message: toError(failure).message,
                      })
                    )
                  : tryFrom(index + 1, [...failedProviders, failed]),
              fresh:
                trigger === 'regenerate-message' || messageId !== undefined,
              history: getAgentHistory(
                mergeMessages(getStoredMessages(data.chatId), messages).filter(
                  ({ id }) => id !== message.id
                )
              ),
              message,
              provider,
              resumeOf,
              runner,
            })
          : Effect.map(
              stream([
                ...failedProviders,
                ...getSkipped(data.chatId).map((id) => ({
                  id,
                  status: 'limited' as const,
                })),
              ]),
              (answer) =>
                failedProviders.length === 0
                  ? answer
                  : Stream.toReadableStream(
                      Stream.fromReadableStream({
                        evaluate: () => answer,
                        onError: withFailedAgents(failedProviders),
                      })
                    )
            )
      }
      return yield* tryFrom(0, [])
    })
  },
})
