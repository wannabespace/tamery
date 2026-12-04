import { servesModel } from '@tamery/ai/models/settings'
import type { ListAiProviders } from '@tamery/api/modules/ai/rpcs/list-ai-providers'
import { useQuery } from '@tanstack/react-query'
import { Predicate } from 'effect'
import type { Rpc } from 'effect/rpc'

import { useIsSignedIn } from '~/lib/auth'
import { rpc } from '~/lib/rpc'

export type AiProvider = Rpc.Success<typeof ListAiProviders>[number]

export const aiProvidersQueryOptions = rpc.ListAiProviders.queryOptions()

export const hasOwnAiProvider = (providers: readonly AiProvider[]) =>
  providers.some(({ enabled, kind }) => enabled && kind !== 'tamery')

export type ChatBlock = 'needs-plan' | 'off' | 'spent'

/** WARN(contract): The list's Tamery status is the server's answer to whether credits pay now, so a null one on Tamery means it can answer. */
export const getChatWriters = (
  providers: readonly AiProvider[],
  localAgentIds: readonly string[] | null
) =>
  providers.filter((provider) => {
    if (!provider.enabled) {
      return false
    }
    if (provider.kind === 'tamery') {
      return !provider.status
    }
    return (
      provider.kind !== 'agent' ||
      !!localAgentIds?.includes(provider.agentId ?? '')
    )
  })

/** WARN(contract): A pin stays a choice while it is off, out of credits or alone, so the chat always shows it and a way back to Automatic. */
export const getProviderChoices = (
  providers: readonly AiProvider[],
  model: { provider: string },
  localAgentIds: readonly string[] | null,
  pinned: AiProvider | undefined
) => {
  const writers = getChatWriters(providers, localAgentIds)
  const choices = providers.filter(
    (provider) =>
      provider === pinned ||
      (writers.includes(provider) && servesModel(provider, model))
  )
  return pinned || choices.length > 1 ? choices : []
}

export const getChatBlock = (providers: readonly AiProvider[]): ChatBlock => {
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

export const useAiProviders = () => {
  const isSignedIn = useIsSignedIn()
  const { data, isLoading } = useQuery({
    ...aiProvidersQueryOptions,
    enabled: isSignedIn,
  })
  return { aiProviders: data ?? [], isLoading }
}
