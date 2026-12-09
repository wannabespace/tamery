import {
  AGENT_FAMILY_NAMES,
  AI_KEY_PROVIDERS,
} from '@tamery/shared/ai/provider'
import {
  AiEndpointRejected,
  AiKeyRefused,
  AiProvidersFull,
  AiProviderUnreachable,
  PrivateAiEndpoint,
} from '@tamery/shared/errors/ai'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { objectEntries } from '@tamery/shared/utils'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const text = (max: number) =>
  Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(max))

export const AiProviderName = Schema.NullOr(text(200))

export const AddAiProvider = makeRpc('AddAiProvider', {
  error: Schema.Union([
    AiEndpointRejected,
    AiKeyRefused,
    AiProvidersFull,
    AiProviderUnreachable,
    PrivateAiEndpoint,
  ]),
  payload: Schema.Union([
    Schema.Struct({
      key: text(500),
      kind: Schema.Literals(
        objectEntries(AI_KEY_PROVIDERS).map(([provider]) => provider)
      ),
      name: AiProviderName,
    }),
    Schema.Struct({
      baseUrl: text(500),
      key: Schema.NullOr(text(500)),
      kind: Schema.Literal('endpoint'),
      model: text(200),
      name: AiProviderName,
    }),
    Schema.Struct({
      agentId: Uuid7,
      family: Schema.NullOr(Schema.Literals(AGENT_FAMILY_NAMES)),
      kind: Schema.Literal('agent'),
      name: text(200),
    }),
  ]),
}).middleware(Auth)
