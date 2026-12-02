import { aiProviders } from './routers/account/ai-providers'
import { aiUsage } from './routers/account/ai-usage'
import { completeQuery } from './routers/ai/complete-query'
import { diagnoseConnection } from './routers/ai/diagnose-connection'
import { filters } from './routers/ai/filters'
import { fixQuery } from './routers/ai/fix-query'
import { updateQuery } from './routers/ai/update-query'
import { AiRpcs } from './rpcs'

export const aiHandlers = AiRpcs.toLayer({
  'account.aiProviders.add': aiProviders.add,
  'account.aiProviders.list': aiProviders.list,
  'account.aiProviders.recordAgentFailure': aiProviders.recordAgentFailure,
  'account.aiProviders.remove': aiProviders.remove,
  'account.aiProviders.reorder': aiProviders.reorder,
  'account.aiProviders.setEnabled': aiProviders.setEnabled,
  'account.aiUsage': aiUsage,
  'ai.completeQuery': completeQuery,
  'ai.diagnoseConnection': diagnoseConnection,
  'ai.filters': filters,
  'ai.fixQuery': fixQuery,
  'ai.updateQuery': updateQuery,
})
