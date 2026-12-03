import {
  AGENT_FAMILY_NAMES,
  AI_KEY_PROVIDERS,
  AI_PROVIDER_STATUSES,
} from '@tamery/shared/ai-provider'
import { objectEntries } from '@tamery/shared/utils'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions } from '../../../rpc/middleware'

export const ProviderId = Schema.String.check(Schema.isUUID(7))

const AiProviderFields = {
  baseUrl: Schema.NullOr(Schema.String),
  enabled: Schema.Boolean,
  end: Schema.NullOr(Schema.String),
  family: Schema.NullOr(Schema.Literals(AGENT_FAMILY_NAMES)),
  id: ProviderId,
  model: Schema.NullOr(Schema.String),
  status: Schema.NullOr(
    Schema.Literals([...AI_PROVIDER_STATUSES, 'needs-plan'])
  ),
  statusAt: Schema.NullOr(Schema.Date),
}

export const ListAiProviders = Rpc.make('ListAiProviders', {
  success: Schema.mutable(
    Schema.Array(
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
    )
  ),
}).middleware(Permissions)
