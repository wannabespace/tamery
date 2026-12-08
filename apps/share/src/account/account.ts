import { pick } from '@tamery/shared/utils'
import { queryOptions } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { Effect } from 'effect'
import { z } from 'zod'

import { ApiClient } from '../api/api'
import { runtime } from '../api/runtime'
import { getSessionUser } from './account.server'

const getViewer = createServerFn({ method: 'GET' }).handler(() =>
  getSessionUser()
)

export const viewerQueryOptions = queryOptions({
  queryFn: () => getViewer(),
  queryKey: ['viewer'],
  staleTime: 'static',
})

export const getMyShares = createServerFn({ method: 'GET' }).handler(
  async () => {
    const shares = await runtime.runPromise(
      Effect.andThen(ApiClient, (api) => api.ListShares())
    )
    return shares.map((share) =>
      pick(share, [
        'connection',
        'expiresAt',
        'failingSince',
        'hasPassword',
        'id',
        'name',
        'refresh',
        'schema',
        'table',
      ])
    )
  }
)

export type MyShare = Awaited<ReturnType<typeof getMyShares>>[number]

export const stopSharing = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.uuid() }))
  .handler(({ data }) =>
    runtime.runPromise(
      Effect.andThen(ApiClient, (api) => api.RemoveShare(data))
    )
  )
