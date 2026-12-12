import { servesModel } from '@tamery/ai/models/settings'
import type { ListAiProviders } from '@tamery/api-contract/ai/list-ai-providers'
import { Predicate } from 'effect'
import type { Rpc } from 'effect/rpc'

export type AiProvider = Rpc.Success<typeof ListAiProviders>[number]

export const hasOwnAiProvider = (providers: readonly AiProvider[]) =>
  providers.some(({ enabled, kind }) => enabled && kind !== 'tamery')

export type ChatBlock = 'needs-plan' | 'off' | 'offline' | 'spent'

/** WARN(contract): The list's Tamery status is the server's answer to whether credits pay now, so a null one on Tamery means it can answer. */
export const getChatWriters = (
  providers: readonly AiProvider[],
  agentIds: readonly string[] | null
) =>
  providers.filter((provider) => {
    if (!provider.enabled) {
      return false
    }
    if (provider.kind === 'tamery') {
      return !provider.status
    }
    return (
      provider.kind !== 'agent' || !!agentIds?.includes(provider.agentId ?? '')
    )
  })

export const getProviderChoices = (
  providers: readonly AiProvider[],
  model: { provider: string },
  agentIds: readonly string[] | null,
  pinned: AiProvider | undefined
) => {
  const writers = getChatWriters(providers, agentIds)
  const choices = providers.filter(
    (provider) =>
      provider === pinned ||
      (writers.includes(provider) && servesModel(provider, model))
  )
  return pinned || choices.length > 1 ? choices : []
}

/** WARN(contract): `offline` only when an unreachable agent outranks every enabled provider, so a plan or budget block ranked first still shows. */
export const getChatBlock = (
  providers: readonly AiProvider[],
  agentIds?: readonly string[] | null
): ChatBlock => {
  const first = providers.find(
    ({ agentId, enabled, kind }) =>
      enabled && (kind !== 'agent' || !agentIds?.includes(agentId ?? ''))
  )
  if (agentIds !== undefined && first?.kind === 'agent') {
    return 'offline'
  }
  const tamery = providers.find(({ kind }) => kind === 'tamery')
  if (tamery?.status === 'needs-plan') {
    return 'needs-plan'
  }
  return tamery?.enabled && tamery.status === 'limited' ? 'spent' : 'off'
}

// WARN(contract): Every chat procedure checks only `ai.chat.use`, so a chat's MissingPermission means no plan and no provider of the user's own.
export const isChatBlockError = (error: unknown) =>
  Predicate.isTagged(error, 'AiBudgetSpent') ||
  Predicate.isTagged(error, 'NoAiProvider') ||
  Predicate.isTagged(error, 'MissingPermission')
