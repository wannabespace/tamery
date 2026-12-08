import { ACTIVE_SUBSCRIPTION_STATUSES } from '@tamery/shared/constants'
import { useQuery } from '@tanstack/react-query'

import { authClient } from '~/core/auth'
import { callApi } from '~/core/runtime'

export const useSubscription = () => {
  const { data } = authClient.useSession()
  const isSignedIn = !!data?.user.id
  const { data: list } = useQuery({
    enabled: isSignedIn,
    queryFn: ({ signal }) =>
      callApi((api) => api.ListSubscriptions(), { signal }),
    queryKey: ['account', 'subscription', 'list'],
  })

  if (!isSignedIn) {
    return null
  }

  return (
    list?.find((s) =>
      ACTIVE_SUBSCRIPTION_STATUSES.includes(
        s.status as (typeof ACTIVE_SUBSCRIPTION_STATUSES)[number]
      )
    ) ?? null
  )
}
