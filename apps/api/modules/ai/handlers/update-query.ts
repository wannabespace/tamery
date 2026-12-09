import { updateQuery } from '@tamery/ai/server/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession, Payer } from '@tamery/api-contract/context'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { withAbortSignal } from '~/platform/abort-signal'

import { providerFailed } from '../provider-failed'

export const updateQueryHandler = AiRpcs.toLayerHandler(
  'UpdateQuery',
  (input) =>
    Effect.gen(function* update() {
      const { user } = yield* CurrentSession
      const payer = yield* Payer
      return yield* withAbortSignal((signal) =>
        updateQuery({
          connectionType: input.type,
          context: input.context,
          editor: input.editor,
          images: input.images.map(
            ({ data, type }) =>
              new File([Uint8Array.from(data)], 'image', { type })
          ),
          prompt: input.prompt,
          signal,
          query: input.query,
          telemetry: payer.telemetry(
            { feature: AiFeature.UpdateQuery, userId: user.id },
            () => payer.providers[0]
          ),
        }).pipe(Effect.orDie)
      ).pipe(providerFailed('query edit', () => AiRequestFailed.of('update')))
    })
)
