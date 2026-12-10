import { SyncType } from '@tamery/shared/enums/sync-type'
import { useQueries } from '@tanstack/react-query'
import { Semaphore } from 'effect'

import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'
import { resolveQueryKey } from '~/core/connection/save-details'
import { runtime } from '~/core/runtime'

import { useWorkspaces } from '../workspace/use-workspaces'
import { useConnectionRows } from './use-connection-rows'

const RESOLVE_RETRIES = 3
const resolving = Semaphore.makeUnsafe(3)

export const useResolveConnections = () => {
  const { active } = useWorkspaces()
  const { rows } = useConnectionRows(active?.id ?? null)

  useQueries({
    queries: rows
      .filter(
        ({ connection }) =>
          connection.syncType !== SyncType.CloudWithoutConnectionString &&
          getAvailability(connection, null).status !== 'unsupported'
      )
      .map(({ connection }) => ({
        queryFn: async () => {
          const { connectionStringsCollection: strings } = getCollections()
          await runtime.runPromise(
            resolving.withPermits(1)(strings.utils.resolve(connection))
          )
          return null
        },
        queryKey: [
          ...resolveQueryKey(connection.id),
          connection.updatedAt.getTime(),
        ],
        retry: RESOLVE_RETRIES,
        staleTime: Infinity,
      })),
  })
}
