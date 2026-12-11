import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../middleware'
import { AddAiProvider } from './add-ai-provider'
import { CompleteQuery } from './complete-query'
import { DiagnoseConnection } from './diagnose-connection'
import { FixQuery } from './fix-query'
import { GenerateFilters } from './generate-filters'
import { GetAiMemory } from './get-ai-memory'
import { GetAiUsage } from './get-ai-usage'
import { GetOpenRouterLimit } from './get-open-router-limit'
import { ListAiProviders } from './list-ai-providers'
import { RecordAgentFailure } from './record-agent-failure'
import { RemoveAiProvider } from './remove-ai-provider'
import { ReorderAiProviders } from './reorder-ai-providers'
import { SetAiMemory } from './set-ai-memory'
import { SetAiProviderEnabled } from './set-ai-provider-enabled'
import { UpdateAiProvider } from './update-ai-provider'
import { UpdateQuery } from './update-query'

export const AiRpcs = RpcGroup.make(
  AddAiProvider,
  ListAiProviders,
  RecordAgentFailure,
  RemoveAiProvider,
  ReorderAiProviders,
  SetAiProviderEnabled,
  UpdateAiProvider,
  GetAiMemory,
  GetAiUsage,
  GetOpenRouterLimit,
  SetAiMemory,
  CompleteQuery,
  DiagnoseConnection,
  GenerateFilters,
  FixQuery,
  UpdateQuery
).middleware(RequestLog)
