import { useQueries } from '@tanstack/react-query'
import { Effect, Semaphore } from 'effect'

import { getCollections } from '~/core/collections'
import { canResolve } from '~/core/connection/availability'
import { resolveQueryKey } from '~/core/connection/save-details'
import { getRunsOn, useRunsOn } from '~/core/machine/runs-on'
import { runtime } from '~/core/runtime'

import { useWorkspaces } from '../workspace/use-workspaces'
import { useConnectionRows } from './use-connection-rows'

const RESOLVE_RETRIES = 3
const resolving = Semaphore.makeUnsafe(3)

export const useResolveConnections = () => {
  const { active } = useWorkspaces()
  const { rows } = useConnectionRows(active?.id ?? null)
  const getRunsOnNow = useRunsOn()

  useQueries({
    queries: rows
      .filter(({ connection }) =>
        canResolve(connection, getRunsOnNow(connection.id))
      )
      .map(({ connection }) => ({
        queryFn: async () => {
          const { connectionStringsCollection: strings } = getCollections()
          await runtime.runPromise(
            resolving.withPermits(1)(
              Effect.suspend(() =>
                canResolve(connection, getRunsOn(connection.id))
                  ? strings.utils.resolve(connection)
                  : Effect.interrupt
              )
            )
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
