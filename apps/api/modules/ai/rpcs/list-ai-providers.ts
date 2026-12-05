import {
  AGENT_FAMILY_NAMES,
  AI_KEY_PROVIDERS,
  AI_PROVIDER_STATUSES,
} from '@tamery/shared/ai-provider'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { objectEntries } from '@tamery/shared/utils'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions } from '../../../rpc/middleware'

const AiProviderFields = {
  baseUrl: Schema.NullOr(Schema.String),
  enabled: Schema.Boolean,
  end: Schema.NullOr(Schema.String),
  family: Schema.NullOr(Schema.Literals(AGENT_FAMILY_NAMES)),
  id: Uuid7,
  model: Schema.NullOr(Schema.String),
  status: Schema.NullOr(
    Schema.Literals([...AI_PROVIDER_STATUSES, 'needs-plan'])
  ),
  statusAt: Schema.NullOr(Schema.Date),
}

export const ListAiProviders = Rpc.make('ListAiProviders', {
  defect: RpcDefect,
  success: Schema.Array(
    Schema.Union([
      Schema.Struct({
        ...AiProviderFields,
        agentId: Schema.String,
        kind: Schema.Literal('agent'),
        name: Schema.String,
      }),
      Schema.Struct({
        ...AiProviderFields,
        agentId: Schema.Null,
        kind: Schema.Literals([
          ...objectEntries(AI_KEY_PROVIDERS).map(([provider]) => provider),
          'endpoint',
          'tamery',
        ]),
        name: Schema.Null,
      }),
    ])
  ),
}).middleware(Permissions)
