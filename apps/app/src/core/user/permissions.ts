import type { Permissions } from '@tamery/shared/permissions'
import { getPermissions } from '@tamery/shared/permissions'
import { FREE_SHARE_LIMIT_MESSAGE } from '@tamery/shared/usage'
import { Result } from 'better-result'
import { createPermix } from 'permix'
import { usePermix } from 'permix/react'
import { useEffect } from 'react'

import { queryClient } from '~/lib/query-client'
import { setIsSubscriptionDialogOpen } from '~/store'

import { aiKeysQueryOptions, useAiKeys } from './ai-key'
import {
  isActiveSubscription,
  subscriptionsQueryOptions,
  useSubscription,
} from './use-subscription'

// oxlint-disable-next-line tamery/no-comments
// check() throws until setup() runs, so every route under _protected must stay behind loadPermissions.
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
    { offerAiKey: path === 'ai.chat.use' }
  )

  return false
}

export const loadPermissions = async () => {
  const [subscriptions, aiKeys] = await Promise.all([
    Result.tryPromise(() =>
      queryClient.query({
        ...subscriptionsQueryOptions,
        staleTime: 'static',
      })
    ),
    Result.tryPromise(() => queryClient.query(aiKeysQueryOptions)),
  ])

  permix.setup(
    getPermissions({
      hasAiKey: aiKeys.unwrapOr([]).some(({ enabled }) => enabled),
      subscription:
        subscriptions.unwrapOr(null)?.find(isActiveSubscription) ?? null,
    })
  )
}

export const usePermissionsSync = () => {
  const { isLoading, subscription } = useSubscription()
  const { aiKeys, isLoading: isAiKeyLoading } = useAiKeys()
  const hasAiKey = aiKeys.some(({ enabled }) => enabled)

  useEffect(() => {
    if (!isLoading && !isAiKeyLoading) {
      permix.setup(getPermissions({ hasAiKey, subscription }))
    }
  }, [isLoading, isAiKeyLoading, hasAiKey, subscription])
}
