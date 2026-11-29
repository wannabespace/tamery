import { toError } from '@tamery/shared/utils'
import { Cause, Exit } from 'effect'
import { memoize } from 'memoza'
import { createStore } from 'seitu'

export interface QueryLog {
  id: string
  query: string
  createdAt: Date
  result: unknown | null
  duration: number | null
  values: unknown[]
  error: string | null
}

const LOG_LIMIT = 500

export const getQueryLogsStore = memoize((_resourceId: string) =>
  createStore<QueryLog[]>([])
)

const patchLog = (
  store: ReturnType<typeof getQueryLogsStore>,
  id: string,
  patch: Partial<QueryLog>
) =>
  store.set((logs) =>
    logs.map((log) => (log.id === id ? { ...log, ...patch } : log))
  )

export interface QueryLogEntry {
  query: string
  values?: unknown[]
}

export type QueryLogFinish = (
  exit: Exit.Exit<{ duration: number; result: unknown }, unknown>
) => void

export const logQuery = ({
  resourceId,
  query,
  values = [],
}: QueryLogEntry & { resourceId: string }): QueryLogFinish => {
  const store = getQueryLogsStore(resourceId)
  const id = crypto.randomUUID()

  store.set((logs) =>
    [
      ...logs,
      {
        createdAt: new Date(),
        duration: null,
        error: null,
        id,
        query,
        result: null,
        values,
      },
    ].slice(-LOG_LIMIT)
  )

  return (exit) =>
    patchLog(
      store,
      id,
      Exit.isSuccess(exit)
        ? exit.value
        : { error: toError(Cause.squash(exit.cause)).message }
    )
}
