import { useQuery } from '@tanstack/react-query'

import { posthog } from '~/core/analytics/posthog'
import { runQuery } from '~/core/browse/run'
import type { Connection } from '~/core/connection/sync'

export interface Run {
  nonce: number
  sql: string
}

export const useQueryRun = ({
  connection,
  resourceName,
  run,
  source,
}: {
  connection: Connection
  resourceName: string | null
  run: Run | null
  source: 'editor' | 'saved'
}) =>
  useQuery({
    enabled: run !== null,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const started = Date.now()
      const capture = (outcome: { failed: boolean; rows: number }) =>
        posthog.capture('query_run', {
          ...outcome,
          duration_ms: Date.now() - started,
          source,
          stopped: signal.aborted,
          type: connection.type,
        })
      try {
        const response = await runQuery(
          connection,
          { query: run?.sql ?? '', resourceName },
          signal
        )
        void capture({
          failed: false,
          rows: response.result.reduce((sum, { rows }) => sum + rows.length, 0),
        })
        return response
      } catch (error) {
        void capture({ failed: true, rows: 0 })
        throw error
      }
    },
    queryKey: ['run', connection.id, resourceName, run?.sql, run?.nonce],
    staleTime: Infinity,
  })
