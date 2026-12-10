import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { posthog } from '~/core/analytics/posthog'
import { runQuery } from '~/core/browse/run'
import type { Connection } from '~/core/connection/sync'

export interface Run {
  readOnly: boolean
  sql: string
}

export const useQueryRun = ({
  connection,
  resourceName,
  source,
}: {
  connection: Connection
  resourceName: string | null
  source: 'editor' | 'saved'
}) => {
  const controller = useRef<AbortController | null>(null)
  const mutation = useMutation({
    mutationFn: async ({ readOnly, sql }: Run) => {
      controller.current = new AbortController()
      const { signal } = controller.current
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
          { query: sql, readOnly, resourceName },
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
  })

  useEffect(() => () => controller.current?.abort(), [])

  return {
    data: mutation.data,
    error: mutation.error,
    lastRun: mutation.variables ?? null,
    run: mutation.mutate,
    running: mutation.isPending,
    stop: () => {
      controller.current?.abort()
      mutation.reset()
    },
  }
}
