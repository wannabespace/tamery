import { Layer } from 'effect'

import { addAiProviderHandler } from './add-ai-provider'
import { completeQueryHandler } from './complete-query'
import { diagnoseConnectionHandler } from './diagnose-connection'
import { fixQueryHandler } from './fix-query'
import { generateFiltersHandler } from './generate-filters'
import { getAiMemoryHandler } from './get-ai-memory'
import { getAiUsageHandler } from './get-ai-usage'
import { getOpenRouterLimitHandler } from './get-open-router-limit'
import { listAiProvidersHandler } from './list-ai-providers'
import { recordAgentFailureHandler } from './record-agent-failure'
import { removeAiProviderHandler } from './remove-ai-provider'
import { reorderAiProvidersHandler } from './reorder-ai-providers'
import { setAiMemoryHandler } from './set-ai-memory'
import { setAiProviderEnabledHandler } from './set-ai-provider-enabled'
import { updateAiProviderHandler } from './update-ai-provider'
import { updateQueryHandler } from './update-query'

export const aiHandlers = Layer.mergeAll(
  addAiProviderHandler,
  completeQueryHandler,
  diagnoseConnectionHandler,
  fixQueryHandler,
  generateFiltersHandler,
  getAiMemoryHandler,
  getAiUsageHandler,
  getOpenRouterLimitHandler,
  listAiProvidersHandler,
  recordAgentFailureHandler,
  removeAiProviderHandler,
  reorderAiProvidersHandler,
  setAiMemoryHandler,
  setAiProviderEnabledHandler,
  updateAiProviderHandler,
  updateQueryHandler
)
