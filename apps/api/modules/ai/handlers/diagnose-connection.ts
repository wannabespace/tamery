import { diagnoseConnection } from '@tamery/ai/server/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession, RequestInfo } from '@tamery/api-contract/context'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { AiUsage } from '~/modules/billing'
import { withAbortSignal } from '~/platform/abort-signal'

import { providerFailed } from '../provider-failed'

export const diagnoseConnectionHandler = AiRpcs.toLayerHandler(
  'DiagnoseConnection',
  Effect.gen(function* makeDiagnoseConnection() {
    const aiUsage = yield* AiUsage
    return ({ error, ...settings }) =>
      Effect.gen(function* diagnose() {
        const { user } = yield* CurrentSession
        const { isDesktop } = yield* RequestInfo
        return yield* withAbortSignal((signal) =>
          diagnoseConnection({
            error,
            settings: { ...settings, runtime: isDesktop ? 'desktop' : 'web' },
            signal,
            telemetry: aiUsage.telemetry({
              feature: AiFeature.DiagnoseConnection,
              ownKey: false,
              userId: user.id,
            }),
          }).pipe(Effect.orDie)
        ).pipe(
          providerFailed('connection diagnosis', () =>
            AiRequestFailed.of('diagnose')
          )
        )
      })
  })
)
