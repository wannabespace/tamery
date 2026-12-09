import { fixQuery } from '@tamery/ai/server/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession, Payer } from '@tamery/api-contract/context'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { withAbortSignal } from '~/platform/abort-signal'

import { providerFailed } from '../provider-failed'

export const fixQueryHandler = AiRpcs.toLayerHandler('FixQuery', (input) =>
  Effect.gen(function* fix() {
    const { user } = yield* CurrentSession
    const payer = yield* Payer
    return yield* withAbortSignal((signal) =>
      fixQuery({
        connectionType: input.type,
        context: input.context,
        editor: input.editor,
        error: input.error,
        signal,
        query: input.query,
        telemetry: payer.telemetry(
          { feature: AiFeature.FixQuery, userId: user.id },
          () => payer.providers[0]
        ),
      }).pipe(Effect.orDie)
    ).pipe(providerFailed('query fix', () => AiRequestFailed.of('fix')))
  })
)
