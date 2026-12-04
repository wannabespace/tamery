import { queryOptions } from '@tanstack/react-query'

import { callApi } from './runtime'

export const releasesQueryOptions = queryOptions({
  queryFn: ({ signal }) => callApi((api) => api.ListReleases(), { signal }),
  queryKey: ['releases'],
})

export const userCountQueryOptions = queryOptions({
  queryFn: ({ signal }) => callApi((api) => api.GetUserCount(), { signal }),
  queryKey: ['userCount'],
})
