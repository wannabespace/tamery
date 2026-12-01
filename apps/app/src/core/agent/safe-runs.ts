import type { ChatTools } from '@tamery/ai/tools'
import type { SafeEntry } from '@tamery/shared/safe-storage'

import { safeEntries } from './safe-entries'
import type { AgentTarget } from './target'

type Target = AgentTarget & { statement: string }
type ResultSets = ChatTools['execute']['output']
type Run = { error: string } | { sets: ResultSets }

export const SAFE_RUN_FAILED =
  'The statement failed. Its error stays on its card for the user, since it can hold a safe storage value: ask them what it says.'

const KEPT = 50
const runs = new Map<string, Run>()

const key = ({ connectionId, resource, statement }: Target) =>
  JSON.stringify([connectionId, resource, statement])

const keep = (target: Target, run: Run) => {
  runs.set(key(target), run)
  const [oldest] = runs.keys()
  if (runs.size > KEPT && oldest) {
    runs.delete(oldest)
  }
}

/** WARN: Redaction matches a value exactly, so a transformed one (base64, reverse, a driver error quoting a cast) passes it: the chat, and so the model, gets no rows or error text, and the card reads them from this window's memory. */
export const safeRuns = {
  failed: (target: Target, error: unknown, hidden: SafeEntry[]) => {
    const failure = safeEntries.redactedError(error, hidden)
    keep(target, { error: failure.message })
    return Object.assign(failure, { message: SAFE_RUN_FAILED })
  },
  shown: (target: Target) => {
    const run = runs.get(key(target))
    return run && 'sets' in run ? run.sets : undefined
  },
  shownError: (target: Target | undefined, errorText: string) => {
    const run = target && runs.get(key(target))
    return run && 'error' in run ? run.error : errorText
  },
  withhold: <Set extends ResultSets[number]>(
    target: Target,
    sets: Set[]
  ): Set[] => {
    keep(target, { sets })
    return sets.map((set) => ({ ...set, rows: set.rows.map(() => []) }))
  },
}
