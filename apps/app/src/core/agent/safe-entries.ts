import type { ChatTools } from '@tamery/ai/tools'
import { coldDialect } from '@tamery/connection/queries/kysely'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import type { SafeEntry } from '@tamery/shared/safe-storage'
import { safeStorage } from '@tamery/shared/safe-storage'
import { toError } from '@tamery/shared/utils'
import { dialects, tokenize } from '@tamery/sql'
import { Cause, Exit } from 'effect'
import { sql } from 'kysely'

import type { QueryParams } from '~/core/runtime/query'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'

import type { AgentTarget } from './target'

type Target = AgentTarget & { statement: string }
type ResultSets = ChatTools['execute']['output']

const WHOLE_PLACEHOLDER = /^(?<quote>['"]?)\{\{safe:[^{}]+\}\}\k<quote>$/u

export const SAFE_RUN_FAILED =
  'The statement failed. Its error stays on its card for the user, since it can hold a safe storage value: ask them what it says.'

const SHOWN_RUNS_KEPT = 50
const shownRuns = new Map<string, { error: string } | { sets: ResultSets }>()

const shownKey = ({ connectionId, resource, statement }: Target) =>
  JSON.stringify([connectionId, resource, statement])

const show = (
  target: Target,
  run: { error: string } | { sets: ResultSets }
) => {
  shownRuns.set(shownKey(target), run)
  const [oldest] = shownRuns.keys()
  if (shownRuns.size > SHOWN_RUNS_KEPT && oldest) {
    shownRuns.delete(oldest)
  }
}

const toLiteral = (dialect: Dialect) => (value: string) =>
  isSqlDialect(dialect)
    ? sql.lit(value).compile(coldDialect(dialect)).sql
    : JSON.stringify(value)

// WARN: Keeps the failure's class and fields (a `DriverError`'s tag, an ORPCError's code and data), so a retry or Allow still reads them.
const redactedError = (error: unknown, hidden: SafeEntry[]): Error => {
  const failure = toError(error)
  return Object.assign(
    Object.create(Object.getPrototypeOf(failure)) as Error,
    safeStorage.redact({ ...failure }, hidden),
    { message: safeStorage.redact(failure.message, hidden) }
  )
}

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
  // WARN: `fill` swaps the placeholder wherever it stands: inside a string or a comment it would cut the literal around the value.
  inText: (statement: string, dialect: Dialect) =>
    isSqlDialect(dialect) &&
    tokenize(statement, dialects[dialect]).tokens.some(
      ({ text }) => text.includes('{{safe:') && !WHOLE_PLACEHOLDER.test(text)
    ),
  // WARN: A driver error can quote a transformed value (`CAST(reverse(…) AS int)`), which exact redaction misses: the chat gets `SAFE_RUN_FAILED` and the card reads the error from this window's memory.
  failed: (target: Target, error: unknown, hidden: SafeEntry[]) => {
    const failure = redactedError(error, hidden)
    show(target, { error: failure.message })
    return Object.assign(failure, { message: SAFE_RUN_FAILED })
  },
  redactedError,
  shown: (target: Target) => {
    const run = shownRuns.get(shownKey(target))
    return run && 'sets' in run ? run.sets : undefined
  },
  shownError: (target: Target | undefined, errorText: string) => {
    const run = target && shownRuns.get(shownKey(target))
    return run && 'error' in run ? run.error : errorText
  },
  // WARN: Redaction matches the value exactly, so a transformed one (base64, reverse, substr) passes it: the chat, and so the model, gets row counts and column names only. The rows stay in this window's memory for its card.
  withhold: <Set extends ResultSets[number]>(
    target: Target,
    sets: Set[]
  ): Set[] => {
    show(target, { sets })
    return sets.map((set) => ({ ...set, rows: set.rows.map(() => []) }))
  },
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
