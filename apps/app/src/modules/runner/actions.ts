import { createContext, use } from 'react'

import type { FailedRunnerResult } from './run'
import type { Query } from './sync'

export interface RunnerActions {
  runCurrent: () => void
  runAll: () => void
  explainCurrent: () => void
  saveCurrent: () => void
  saveAll: () => void
  renameSaved: (query: Query) => void
  format: () => void
  askAi: () => void
  fixWithAi: (result: FailedRunnerResult) => void
  focus: () => void
}

export const RunnerActionsContext = createContext<RunnerActions | null>(null)

export const useRunnerActions = () => {
  const actions = use(RunnerActionsContext)
  if (!actions) {
    throw new Error('RunnerActionsContext is not provided')
  }
  return actions
}
