import type { Dialect } from '@tamery/shared/enums/connection-type'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import { toError } from '@tamery/shared/utils'
import type { Statement } from '@tamery/sql'
import { dialects, statementsFromTokens, unwrapTransaction } from '@tamery/sql'
import { Effect, Exit, Match, Option } from 'effect'
import { memoize } from 'memoza'
import { createStore } from 'seitu'
import { createWebStorageValue } from 'seitu/web'
import { toast } from 'sonner'
import { z } from 'zod'

import { posthog } from '~/core/analytics/posthog'
import { refreshAfterRun } from '~/core/connection/refresh-after-run'
import type { ConnectionResource } from '~/core/connection/sync'
import type { ResultSet } from '~/core/queries/connection/custom'
import { customQuery } from '~/core/queries/connection/custom'
import { statementQuery } from '~/core/queries/connection/statement'
import { createDialectProvider } from '~/core/runtime/dialects/driver'
import { getQueryLanguage } from '~/core/runtime/language'
import type { QueryParams } from '~/core/runtime/query'
import { plural } from '~/utils/plural'

import { SessionRefused } from './errors'
import type { RunnerStatement } from './run'
import type { RunnerTab } from './store'

interface OpenTransaction {
  connectionResource: ConnectionResource
  dialect: Dialect
  failed: boolean
  provider: ReturnType<typeof createDialectProvider>
  ran: Pick<RunnerStatement, 'start' | 'text'>[]
  txId: string
}

type CloseReason = 'commit' | 'ended' | 'rollback' | 'tab_closed'

const state = memoize((_tab: RunnerTab) =>
  createStore<OpenTransaction | null>(null)
)

const openTxIds = createWebStorageValue({
  defaultValue: [],
  key: 'runner-open-transactions',
  schema: z.array(z.string()),
  type: 'sessionStorage',
})

const lostTxCount = openTxIds.get().length
if (lostTxCount > 0) {
  openTxIds.set([])
  toast.info(`${plural(lostTxCount, 'transaction')} rolled back`, {
    description: 'The window reloaded',
  })
}

const close = Effect.fn(function* close(tab: RunnerTab, reason: CloseReason) {
  const open = state(tab).get()
  if (!open) {
    return
  }
  state(tab).set(null)
  const { connectionResource, dialect, provider, ran, txId } = open
  openTxIds.set((ids) => ids.filter((id) => id !== txId))
  posthog.capture('transaction_close', { reason, type: dialect })
  yield* Match.value(reason).pipe(
    Match.when('commit', () => provider.commitTransaction({ txId })),
    Match.when('ended', () => Effect.void),
    Match.orElse(() => provider.rollbackTransaction({ txId })),
    Effect.ensuring(
      Effect.sync(() =>
        refreshAfterRun(
          connectionResource,
          dialect,
          ran.map((statement) => statement.text).join(';\n')
        )
      )
    )
  )
})

const open = Effect.fn(function* openTransaction(
  tab: RunnerTab,
  connectionResource: ConnectionResource,
  params: QueryParams
) {
  const provider = createDialectProvider(params.dialect, params)
  // WARN(race): A run interrupted while the session connects never reaches the registration, so the release rolls the session back; a newer run may already hold the tab's.
  return yield* Effect.acquireUseRelease(
    provider.openSession().pipe(
      Effect.mapError(
        (error) =>
          new SessionRefused({
            message: `The transaction could not stay open (${toError(error).message}). Run the whole block with Run all, or select it, to use the app's own connection.`,
          })
      )
    ),
    ({ txId }) =>
      Effect.sync(() => {
        state(tab).set({
          connectionResource,
          dialect: params.dialect,
          failed: false,
          provider,
          ran: [],
          txId,
        })
        openTxIds.set((ids) => [...ids, txId])
        posthog.capture('transaction_open', { type: params.dialect })
        return txId
      }),
    ({ txId }, exit) =>
      Exit.isFailure(exit)
        ? provider.rollbackTransaction({ txId }).pipe(Effect.ignore)
        : Effect.void
  )
})

const sync = Effect.fn(function* sync(
  tab: RunnerTab,
  txId: string,
  last: { failed: boolean; text: string }
) {
  const current = state(tab).get()
  if (current?.txId !== txId) {
    return
  }
  const status = yield* current.provider
    .transactionStatus({ txId })
    .pipe(Effect.option)
  if (Option.isNone(status)) {
    return
  }
  if (status.value === 'ended') {
    if (current.failed) {
      toast.info('Transaction rolled back', {
        description: 'It had failed, so none of its changes were saved',
      })
    } else if (last.failed) {
      toast.warning('Transaction ended', {
        description: 'The database ended it when the statement failed',
      })
    } else if (!getQueryLanguage(current.dialect).endsTransaction(last.text)) {
      toast.info('Transaction committed', {
        description: 'The database committed it implicitly',
      })
    }
    yield* close(tab, 'ended')
    return
  }
  const failed = status.value === 'failed'
  if (failed && !current.failed) {
    toast.warning('Transaction failed', {
      description:
        'The database ignores further statements until you roll it back',
    })
  }
  state(tab).set((item) => item && { ...item, failed })
})

const run = Effect.fn(function* run({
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
  const language = getQueryLanguage(params.dialect)
  const txId =
    state(tab).get()?.txId ??
    (language.transactions && language.leavesTransactionOpen(statement.text)
      ? yield* open(tab, connectionResource, params)
      : null)
  if (!txId) {
    return yield* Effect.try({
      catch: toError,
      try: () => statementQuery(statement.text, params.dialect),
    }).pipe(Effect.andThen((query) => query.run(params)))
  }
  const sets: ResultSet[] = []
  let lastText = statement.text
  // WARN(engine): One statement at a time: MySQL rejects several in one string.
  yield* Effect.gen(function* inTransaction() {
    for (const part of language.split(statement.text, {
      groupTransactions: false,
    })) {
      lastText = part.text
      sets.push(
        ...(yield* customQuery({ query: part.text }).run({ ...params, txId }))
      )
      state(tab).set(
        (current) =>
          current && {
            ...current,
            ran: [
              ...current.ran,
              { start: statement.start + part.start, text: part.text },
            ],
          }
      )
    }
  }).pipe(
    Effect.onExit((exit) =>
      sync(tab, txId, { failed: Exit.isFailure(exit), text: lastText })
    )
  )
  return sets
})

const step = ({
  dialect,
  statement,
  tab,
  text,
}: {
  dialect: Dialect
  statement: Statement
  tab: RunnerTab
  text: string
}) => {
  if (
    !isSqlDialect(dialect) ||
    !unwrapTransaction(statement.text, dialects[dialect])
  ) {
    return statement
  }
  const steps = statementsFromTokens(
    text,
    statement.tokens,
    dialects[dialect],
    {
      groupTransactions: false,
    }
  )
  const ran = new Set(
    state(tab)
      .get()
      ?.ran.map((item) => item.start)
  )
  const last = steps.findLastIndex((item) => ran.has(item.start))
  return steps[Math.min(last + 1, steps.length - 1)] ?? statement
}

export const runnerTransaction = { close, run, state, step }
