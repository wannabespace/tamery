import { Effect } from 'effect'

import { queryClient } from '~/core/api/query-client'
import { aiProvidersQueryOptions } from '~/core/user/ai-providers'

import { chatProviderPinsValue, getPinnedProvider } from '../stores'

// WARN(contract): A pin whose provider is gone is dropped, but one turned off is sent, so the server refuses the turn instead of falling back.
export const pinnedProviderId = (chatId: string) =>
  Effect.tryPromise(() =>
    queryClient.query({ ...aiProvidersQueryOptions, staleTime: 'static' })
  ).pipe(
    Effect.map((providers) => getPinnedProvider(providers, chatId)?.id),
    Effect.orElseSucceed(() => chatProviderPinsValue.get()[chatId])
  )
