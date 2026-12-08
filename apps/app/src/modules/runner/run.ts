import type { Dialect } from '@tamery/shared/enums/connection-type'
import { queryOptions, skipToken } from '@tanstack/react-query'
import { Effect, Exit, Fiber, FiberMap, Option, Queue, Stream } from 'effect'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
import { refreshAfterRun } from '~/core/connection/refresh-after-run'
import { getConnectionResourceStore } from '~/core/connection/stores'
import type { ConnectionResource } from '~/core/connection/sync'
import type { ResultSet } from '~/core/queries/connection/custom'
import { getQueryLanguage } from '~/core/runtime/language'
import { getConnectionRunsOn } from '~/core/runtime/machine/pairing'
import type { QueryParams } from '~/core/runtime/query'
import { connectionResourceToQueryParams } from '~/core/runtime/query'

import { SessionRefused } from './errors'
import type { HistoryEntry } from './history'
import { runHistory } from './history'
import { RunnerRuns } from './runs'
import type { RunnerTab } from './store'
import { runnerTransaction } from './transaction'

export interface RunnerStatement {
  text: string
  source: string
  start: number
  end: number
}

export interface RunnerError {
  kind: 'block' | 'connection' | 'statement'
  message: string
}

export interface RunnerResult extends Omit<RunnerStatement, 'text'> {
  duration: number
  set: ResultSet | null
  error: RunnerError | null
  stopped: boolean
  skipped: boolean
  pending: boolean
}

export type FailedRunnerResult = RunnerResult & { error: RunnerError }

export interface RunnerRun {
  id: string
  results: RunnerResult[]
  running: boolean
}

const MAX_RESULT_ROWS = 10_000

export const runnerResultsOptions = ({ resourceId, tabId }: RunnerTab) =>
  queryOptions<RunnerRun>({
    gcTime: Number.POSITIVE_INFINITY,
    queryFn: skipToken,
    queryKey: ['query-runner', resourceId, tabId],
  })

const runKey = ({ resourceId, tabId }: RunnerTab) => `${resourceId}\n${tabId}`

export const stopRun = Effect.fn(function* stopRun(tab: RunnerTab) {
  const { runs } = yield* RunnerRuns
  const fiber = yield* FiberMap.get(runs, runKey(tab))
  if (Option.isSome(fiber)) {
    yield* Fiber.interrupt(fiber.value)
  }
})

const watchTab = Effect.fn(function* watchTab(tab: RunnerTab) {
  const { watchers } = yield* RunnerRuns
  const store = getConnectionResourceStore(tab.resourceId)
  yield* FiberMap.run(watchers, runKey(tab), { onlyIfMissing: true })(
    Stream.callback<ReturnType<typeof store.get>>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() =>
          store.subscribe((state) => Queue.offerUnsafe(queue, state))
        ),
        (unsubscribe) => Effect.sync(unsubscribe)
      )
    ).pipe(
      Stream.filter(
        (state) => !state.tabs.some((item) => item.id === tab.tabId)
      ),
      Stream.runHead,
      Effect.andThen(
        Effect.gen(function* closeTab() {
          yield* stopRun(tab)
          if (runnerTransaction.state(tab).get()) {
            yield* runnerTransaction
              .close(tab, 'tab_closed')
              .pipe(Effect.ignore)
            toast.info('Transaction rolled back', {
              description: 'Its query tab was closed',
            })
          }
          queryClient.removeQueries({
            queryKey: runnerResultsOptions(tab).queryKey,
          })
        })
      )
    )
  )
})

const getResult = (
  statement: RunnerStatement,
  patch: Partial<RunnerResult> = {}
): RunnerResult => ({
  duration: 0,
  end: statement.end,
  error: null,
  pending: false,
  set: null,
  skipped: false,
  source: statement.source,
  start: statement.start,
  stopped: false,
  ...patch,
})

const runOne = Effect.fn(function* runOne({
  connectionResource,
  params,
  statement,
  tab,
}: {
  connectionResource: ConnectionResource
  params: QueryParams
  statement: RunnerStatement
  tab: RunnerTab
}) {
  const startedAt = performance.now()
  const inSession = !!runnerTransaction.state(tab).get()
  return yield* runnerTransaction
    .run({ connectionResource, params, statement, tab })
    .pipe(
      Effect.map((sets) =>
        (sets.length > 0 ? sets : [null]).map((set) =>
          getResult(statement, { duration: performance.now() - startedAt, set })
        )
      ),
      Effect.catch((error) => {
        let kind: RunnerError['kind'] = 'statement'
        if (error instanceof SessionRefused) {
          kind = 'connection'
        } else if (
          !inSession &&
          getQueryLanguage(params.dialect).unwrapTransaction(statement.text)
        ) {
          kind = 'block'
        }
        return Effect.succeed([
          getResult(statement, {
            duration: performance.now() - startedAt,
            error: { kind, message: error.message },
          }),
        ])
      })
    )
})

const captureQueryRun = ({
  dialect,
  failed,
  ran,
  results,
  statements,
  stopped,
}: {
  dialect?: Dialect
  failed: boolean
  ran: { duration: number }[]
  results: RunnerResult[]
  statements: number
  stopped: boolean
}) =>
  posthog.capture('query_run', {
    duration_ms: Math.round(
      ran.reduce((total, { duration }) => total + duration, 0)
    ),
    failed,
    rows: results.reduce(
      (total, { set }) => total + (set?.rows.length ?? 0),
      0
    ),
    statements,
    stopped,
    success: !failed && !stopped,
    type: dialect,
  })

export const runStatements = Effect.fn(function* runStatements({
  connectionResource,
  statements,
  tabId,
}: {
  connectionResource: ConnectionResource
  statements: RunnerStatement[]
  tabId: string
}) {
  const tab = { resourceId: connectionResource.id, tabId }
  const key = runKey(tab)
  const { queryKey } = runnerResultsOptions(tab)
  const { runs } = yield* RunnerRuns
  const run: RunnerRun = { id: crypto.randomUUID(), results: [], running: true }
  const slots = statements.map((statement) => [
    getResult(statement, { pending: true }),
  ])
  run.results = slots.flat()
  queryClient.setQueryData(queryKey, { ...run, results: [...run.results] })
  yield* watchTab(tab)

  // WARN(race): Read before the run forks: every statement runs where the run started, even when Runs on changes meanwhile.
  const runsOn = getConnectionRunsOn(connectionResource.connectionId)
  const ran: (Omit<HistoryEntry, 'error' | 'id'> & {
    error: RunnerError | null
  })[] = []
  let params: QueryParams | null = null
  let connectionFailed = false
  let inFlight: { ranAt: number; sql: string } | null = null

  // WARN(race): Keep the body's leading `yieldNow`: it puts the fiber in the map before the run can end, and a fiber interrupted before it starts never publishes its end.
  yield* FiberMap.run(
    runs,
    key
  )(
    Effect.andThen(Effect.fiber, (self) => {
      const isCurrent = () =>
        Option.getOrNull(FiberMap.getUnsafe(runs, key)) === self
      const publish = () => {
        run.results = slots.flat()
        if (isCurrent()) {
          queryClient.setQueryData(queryKey, {
            ...run,
            results: [...run.results],
          })
        }
      }
      return Effect.gen(function* runScript() {
        yield* Effect.yieldNow
        const [first] = statements
        params = yield* connectionResourceToQueryParams(
          connectionResource
        ).pipe(
          Effect.map((resolved) => ({
            ...resolved,
            resultSets: { maxRows: MAX_RESULT_ROWS },
            runsOn,
          })),
          Effect.catch((error) =>
            Effect.sync(() => {
              connectionFailed = true
              if (first) {
                slots.splice(0, slots.length, [
                  getResult(first, {
                    error: { kind: 'connection', message: error.message },
                  }),
                ])
              }
              return null
            })
          )
        )
        if (!params) {
          return
        }
        for (const [index, statement] of statements.entries()) {
          const ranAt = Date.now()
          inFlight = { ranAt, sql: statement.source }
          const results = yield* runOne({
            connectionResource,
            params,
            statement,
            tab,
          })
          inFlight = null
          slots[index] = results
          const [head] = results
          if (head) {
            ran.push({
              duration: head.duration,
              error: head.error,
              ranAt,
              sql: statement.source,
            })
          }
          publish()
          if (head?.error) {
            for (const [skipped, rest] of statements.entries()) {
              if (skipped > index) {
                slots[skipped] = [getResult(rest, { skipped: true })]
              }
            }
            return
          }
        }
      }).pipe(
        Effect.onExit((exit) =>
          Effect.sync(() => {
            const stopped = Exit.isFailure(exit)
            for (const [index, slot] of slots.entries()) {
              slots[index] = slot.map((result) =>
                result.pending ? { ...result, pending: false, stopped } : result
              )
            }
            run.running = false
            publish()
            runHistory.add(connectionResource.id, [
              ...ran.map((entry) => ({
                ...entry,
                error: entry.error?.message ?? null,
              })),
              ...(inFlight
                ? [
                    {
                      ...inFlight,
                      duration: Date.now() - inFlight.ranAt,
                      error: 'Stopped',
                    },
                  ]
                : []),
            ])
            const failedAt = ran.findIndex((entry) => entry.error)
            const dialect = params?.dialect
            captureQueryRun({
              dialect,
              failed: failedAt !== -1 || connectionFailed,
              ran,
              results: run.results,
              statements: statements.length,
              stopped,
            })
            // WARN(race): The pool sees none of an open transaction's writes and would wait on its locks; closing it refreshes instead.
            if (dialect && !runnerTransaction.state(tab).get()) {
              refreshAfterRun(
                connectionResource,
                dialect,
                statements.map((statement) => statement.text).join(';\n')
              )
            }
            if (!isCurrent()) {
              return
            }
            if (stopped) {
              toast.info('Run stopped')
            } else if (failedAt !== -1 && failedAt < statements.length - 1) {
              toast.warning(
                `Statement ${failedAt + 1} of ${statements.length} failed, so the rest did not run`
              )
            }
          })
        )
      )
    })
  )
})
