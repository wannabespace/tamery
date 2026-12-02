import { ACTIVE_SUBSCRIPTION_STATUSES } from '@tamery/shared/constants'
import type { QueryFunctionContext } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { useIsSignedIn } from '~/lib/auth'
import type { RpcOutputs } from '~/lib/rpc'
import { rpc } from '~/lib/rpc'

const SUBSCRIPTIONS_CACHE_KEY = 'tamery.subscriptions'

export const subscriptionsCache = createWebStorageValue({
  defaultValue: null,
  key: SUBSCRIPTIONS_CACHE_KEY,
  schema: z
    .array(z.looseObject({}))
    .nullable()
    .pipe(z.custom<RpcOutputs['account']['subscription']['list'] | null>()),
  type: 'localStorage',
})

const listQueryOptions = rpc.account.subscription.list.queryOptions({
  initialData: () => subscriptionsCache.get() ?? undefined,
})

export const subscriptionsQueryOptions = {
  ...listQueryOptions,
  queryFn: async ({ signal }: QueryFunctionContext) => {
    const list = await rpc.account.subscription.list.call(undefined, { signal })
    subscriptionsCache.set(list)
    return list
  },
}

export const isActiveSubscription = ({ status }: { status: string | null }) =>
  ACTIVE_SUBSCRIPTION_STATUSES.includes(
    status as (typeof ACTIVE_SUBSCRIPTION_STATUSES)[number]
  )

export const useSubscription = () => {
  const isSignedIn = useIsSignedIn()
  const { data: list, isLoading } = useQuery({
    ...subscriptionsQueryOptions,
    enabled: isSignedIn,
  })

  const subscription = list?.find(isActiveSubscription) ?? null

  return { isLoading, subscription }
}
