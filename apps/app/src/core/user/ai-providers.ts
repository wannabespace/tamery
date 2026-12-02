import { servesModel } from '@tamery/ai/models/settings'
import { isAiKeyProvider } from '@tamery/shared/ai-provider'
import { hasErrorCode } from '@tamery/shared/orpc-error'
import { useQuery } from '@tanstack/react-query'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { useIsSignedIn } from '~/lib/auth'
import type { ORPCOutputs } from '~/lib/orpc'
import { orpc } from '~/lib/orpc'

export type AiProvider = ORPCOutputs['account']['aiProviders']['list'][number]

export const dictationModelValue = createWebStorageValue({
  defaultValue: null,
  key: 'dictation-model',
  schema: z.string().nullable(),
  type: 'localStorage',
})

export const aiProvidersQueryOptions =
  orpc.account.aiProviders.list.queryOptions()

export const hasOwnAiProvider = (providers: AiProvider[]) =>
  providers.some(({ enabled, kind }) => enabled && kind !== 'tamery')

export type ChatBlock = 'needs-plan' | 'off' | 'spent'

/** WARN(contract): The list's Tamery status is the server's answer to whether credits pay now, so a null one on Tamery means it can answer. */
export const getChatWriters = (
  providers: AiProvider[],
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
  providers: AiProvider[],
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

export const getChatBlock = (providers: AiProvider[]): ChatBlock => {
  const tamery = providers.find(({ kind }) => kind === 'tamery')
  if (tamery?.status === 'needs-plan') {
    return 'needs-plan'
  }
  return tamery?.enabled && tamery.status === 'limited' ? 'spent' : 'off'
}

// WARN(contract): Every chat procedure checks only `ai.chat.use`, so a chat's FORBIDDEN means no plan and no provider of the user's own.
export const isChatBlockError = (error: unknown) =>
  hasErrorCode(error, 'AI_BUDGET_SPENT') ||
  hasErrorCode(error, 'NO_AI_PROVIDER') ||
  hasErrorCode(error, 'FORBIDDEN')

export const enabledKeyKinds = (providers: AiProvider[]) =>
  providers.flatMap(({ enabled, kind }) =>
    enabled && isAiKeyProvider(kind) ? [kind] : []
  )

export const useAiProviders = () => {
  const isSignedIn = useIsSignedIn()
  const { data, isLoading } = useQuery({
    ...aiProvidersQueryOptions,
    enabled: isSignedIn,
  })
  return { aiProviders: data ?? [], isLoading }
}
