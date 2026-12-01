import { isAiKeyProvider } from '@tamery/shared/ai-provider'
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
