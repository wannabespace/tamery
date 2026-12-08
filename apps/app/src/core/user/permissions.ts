import type { Permissions } from '@tamery/shared/billing/permissions'
import { getPermissions } from '@tamery/shared/billing/permissions'
import {
  FREE_SHARE_LIMIT_MESSAGE,
  FREE_WEEKLY_LIMITS,
} from '@tamery/shared/billing/usage'
import { Effect } from 'effect'
import { createPermix } from 'permix'
import { usePermix } from 'permix/react'
import { useEffect } from 'react'

import { queryClient } from '~/core/api/query-client'
import { setIsSubscriptionDialogOpen } from '~/store'

import {
  aiProvidersQueryOptions,
  hasOwnAiProvider,
  useAiProviders,
} from './ai-providers'
import {
  isActiveSubscription,
  subscriptionsQueryOptions,
  useSubscription,
} from './use-subscription'

// WARN(contract): check() throws until setup() runs, so every route under _protected must stay behind loadPermissions.
export const permix = createPermix<Permissions>()

export const usePermissions = () => usePermix(permix)

const UPGRADE_HINTS: Record<string, string> = {
  'ai.query.completeUnlimited': `The Free plan includes ${FREE_WEEKLY_LIMITS.complete} AI completions a week. Upgrade to Pro for unlimited suggestions.`,
  'share.create': FREE_SHARE_LIMIT_MESSAGE,
}

export const checkOrUpgrade = (...args: Parameters<typeof permix.check>) => {
  if (permix.check(...args)) {
    return true
  }

  const [path] = args

  setIsSubscriptionDialogOpen(
    true,
    typeof path === 'string' ? (UPGRADE_HINTS[path] ?? null) : null
  )

  return false
}

export const loadPermissions = async () => {
  const [subscriptions, aiProviders] = await Effect.runPromise(
    Effect.all(
      [
        Effect.tryPromise(() =>
          queryClient.query({
            ...subscriptionsQueryOptions,
            staleTime: 'static',
          })
        ).pipe(Effect.orElseSucceed(() => null)),
        Effect.tryPromise(() =>
          queryClient.query(aiProvidersQueryOptions)
        ).pipe(Effect.orElseSucceed(() => [])),
      ],
      { concurrency: 'unbounded' }
    )
  )

  permix.setup(
    getPermissions({
      hasAiProvider: hasOwnAiProvider(aiProviders),
      subscription: subscriptions?.find(isActiveSubscription) ?? null,
    })
  )
}

export const usePermissionsSync = () => {
  const { isLoading, subscription } = useSubscription()
  const { aiProviders, isLoading: isAiProviderLoading } = useAiProviders()
  const hasAiProvider = hasOwnAiProvider(aiProviders)

  useEffect(() => {
    if (!isLoading && !isAiProviderLoading) {
      permix.setup(getPermissions({ hasAiProvider, subscription }))
    }
  }, [isLoading, isAiProviderLoading, hasAiProvider, subscription])
}
