import { coldDialect } from '@tamery/connection/queries/kysely'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import type { SafeEntry } from '@tamery/shared/safe-storage'
import { safeStorage } from '@tamery/shared/safe-storage'
import { toError } from '@tamery/shared/utils'
import { Cause, Exit } from 'effect'
import { sql } from 'kysely'

import type { QueryParams } from '~/core/runtime/query'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'

const toLiteral = (dialect: Dialect) => (value: string) =>
  isSqlDialect(dialect)
    ? sql.lit(value).compile(coldDialect(dialect)).sql
    : JSON.stringify(value)

const redactedError = (error: unknown, hidden: SafeEntry[]) =>
  new Error(safeStorage.redact(toError(error).message, hidden))

export const safeEntries = {
  fetch: async (statement: string) => {
    const names = safeStorage.names(statement)
    if (names.length === 0) {
      return []
    }
    const entries = await orpc.account.safeEntries.values.call({ names })
    posthog.capture('safe_entry_used', { entries: names.length })
    return entries
  },
  // WARN: The value goes in as a quoted literal only here, on its way to the driver: the stored, shown and logged statement keeps the placeholder.
  fill: (statement: string, dialect: Dialect, entries: SafeEntry[]) =>
    safeStorage.fill(statement, entries, toLiteral(dialect)),
  // WARN: The driver, its log and its errors also see the literal `fill` wrote, escaped quotes included, so both forms are hidden.
  hidden: (dialect: Dialect, entries: SafeEntry[]) =>
    entries.flatMap((entry) => [
      entry,
      { name: entry.name, value: toLiteral(dialect)(entry.value) },
    ]),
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
