import type { Permissions } from '@tamery/shared/permissions'
import { getPermissions } from '@tamery/shared/permissions'
import { FREE_SHARE_LIMIT_MESSAGE } from '@tamery/shared/usage'
import { createPermix } from 'permix'
import { usePermix } from 'permix/react'
import { useEffect } from 'react'

import { queryClient } from '~/lib/query-client'
import { setIsSubscriptionDialogOpen } from '~/store'

import {
  isActiveSubscription,
  subscriptionsQueryOptions,
  useSubscription,
} from './use-subscription'

// WARN(contract): check() throws until setup() runs, so every route under _protected must stay behind loadPermissions.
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
    typeof path === 'string' ? (UPGRADE_HINTS[path] ?? null) : null
  )

  return false
}

export const loadPermissions = async () => {
  const subscriptions = await queryClient
    .query({ ...subscriptionsQueryOptions, staleTime: 'static' })
    .catch(() => null)

  permix.setup(
    getPermissions({
      subscription: subscriptions?.find(isActiveSubscription) ?? null,
    })
  )
}

export const usePermissionsSync = () => {
  const { isLoading, subscription } = useSubscription()

  useEffect(() => {
    if (!isLoading) {
      permix.setup(getPermissions({ subscription }))
    }
  }, [isLoading, subscription])
}
