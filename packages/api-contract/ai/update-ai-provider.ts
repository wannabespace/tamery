import {
  AiEndpointRejected,
  AiKeyRefused,
  AiProviderUnreachable,
  PrivateAiEndpoint,
} from '@tamery/shared/errors/ai'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { AiProviderName, text } from './add-ai-provider'

export const UpdateAiProvider = makeRpc('UpdateAiProvider', {
  error: Schema.Union([
    AiEndpointRejected,
    AiKeyRefused,
    AiProviderUnreachable,
    PrivateAiEndpoint,
  ]),
  payload: {
    baseUrl: Schema.NullOr(text(500)),
    id: Uuid7,
    key: Schema.NullOr(text(500)),
    model: Schema.NullOr(text(200)),
    name: AiProviderName,
  },
}).middleware(Auth)
