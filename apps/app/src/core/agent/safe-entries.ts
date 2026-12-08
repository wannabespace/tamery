import { coldDialect } from '@tamery/connection/queries/kysely'
import type { SafeEntry } from '@tamery/shared/ai/safe-storage'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import { toError } from '@tamery/shared/utils'
import { dialects, tokenize } from '@tamery/sql'
import { Cause, Effect, Exit } from 'effect'
import { sql } from 'kysely'

import { posthog } from '~/core/analytics/posthog'
import { ApiClient } from '~/core/api/api'
import type { QueryParams } from '~/core/runtime/query'

const WHOLE_PLACEHOLDER = /^(?<quote>['"]?)\{\{safe:[^{}]+\}\}\k<quote>$/u

const toLiteral = (dialect: Dialect) => (value: string) =>
  isSqlDialect(dialect)
    ? sql.lit(value).compile(coldDialect(dialect)).sql
    : JSON.stringify(value)

const redactedError = (error: unknown, hidden: SafeEntry[]): Error => {
  const failure = toError(error)
  return Object.assign(
    Object.create(Object.getPrototypeOf(failure)) as Error,
    safeStorage.redact({ ...failure }, hidden),
    { message: safeStorage.redact(failure.message, hidden) }
  )
}

export const safeEntries = {
  fetch: Effect.fn(function* fetch(statement: string) {
    const names = safeStorage.names(statement)
    if (names.length === 0) {
      return []
    }
    const entries = yield* Effect.andThen(ApiClient, (api) =>
      api.GetSafeEntryValues({ names })
    )
    posthog.capture('safe_entry_used', { entries: names.length })
    return entries
  }),
  /** WARN(security): The only place a value enters the statement, on its way to the driver: what is stored, shown and logged keeps the placeholder. */
  fill: (statement: string, dialect: Dialect, entries: readonly SafeEntry[]) =>
    safeStorage.fill(statement, entries, toLiteral(dialect)),
  /** WARN(security): The driver, its log and its errors see the quoted literal too, so both forms are hidden. */
  hidden: (dialect: Dialect, entries: readonly SafeEntry[]) =>
    entries.flatMap((entry) => [
      entry,
      { name: entry.name, value: toLiteral(dialect)(entry.value) },
    ]),
  inText: (statement: string, dialect: Dialect) =>
    isSqlDialect(dialect) &&
    tokenize(statement, dialects[dialect]).tokens.some(
      ({ text }) => text.includes('{{safe:') && !WHOLE_PLACEHOLDER.test(text)
    ),
  redactedError,
  withRedactedLog: (params: QueryParams, hidden: SafeEntry[]): QueryParams => {
    const { log } = params
    if (!log || hidden.length === 0) {
      return params
    }
    return {
      ...params,
      log: (entry) => {
        const finish = log(safeStorage.redact(entry, hidden))
        return (exit) =>
          finish(
            Exit.isSuccess(exit)
              ? Exit.succeed(safeStorage.redact(exit.value, hidden))
              : Exit.fail(redactedError(Cause.squash(exit.cause), hidden))
          )
      },
    }
  },
}
