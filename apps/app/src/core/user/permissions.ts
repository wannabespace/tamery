import type { Permissions } from '@tamery/shared/permissions'
import { getPermissions } from '@tamery/shared/permissions'
import { FREE_SHARE_LIMIT_MESSAGE } from '@tamery/shared/usage'
import { Result } from 'better-result'
import { createPermix } from 'permix'
import { usePermix } from 'permix/react'
import { useEffect } from 'react'

import { queryClient } from '~/lib/query-client'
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

// WARN: check() throws until setup() runs, so every route under _protected must stay behind loadPermissions.
export const permix = createPermix<Permissions>()

export const usePermissions = () => usePermix(permix)

const UPGRADE_HINTS: Record<string, string> = {
  'share.create': FREE_SHARE_LIMIT_MESSAGE,
}

export const checkOrUpgrade = (...args: Parameters<typeof permix.check>) => {
  if (permix.check(...args)) {
    return true
  }

  const [path] = args

  setIsSubscriptionDialogOpen(
    true,
    typeof path === 'string' ? (UPGRADE_HINTS[path] ?? null) : null,
    { offerAiProvider: path === 'ai.chat.use' }
  )

  return false
}

export const loadPermissions = async () => {
  const [subscriptions, aiProviders] = await Promise.all([
    Result.tryPromise(() =>
      queryClient.query({
        ...subscriptionsQueryOptions,
        staleTime: 'static',
      })
    ),
    Result.tryPromise(() => queryClient.query(aiProvidersQueryOptions)),
  ])

  permix.setup(
    getPermissions({
      hasAiProvider: hasOwnAiProvider(aiProviders.unwrapOr([])),
      subscription:
        subscriptions.unwrapOr(null)?.find(isActiveSubscription) ?? null,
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
