import { diagnoseConnection as diagnose } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { withAbortSignal } from '~/lib/abort-signal'
import { AiUsage } from '~/modules/billing'
import { CurrentSession, RequestInfo } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { providerFailed } from '../../provider-failed'
import type { DiagnoseConnectionPayload } from '../../rpcs'

export const diagnoseConnection = Effect.fn('ai.diagnoseConnection')(
  function* diagnoseConnection({
    error,
    ...settings
  }: typeof DiagnoseConnectionPayload.Type) {
    const { user } = yield* CurrentSession
    yield* rateLimit({
      key: `ai-diagnose-connection:${user.id}`,
      limit: 30,
      window: '1 hour',
    })
    const { isDesktop } = yield* RequestInfo
    const aiUsage = yield* AiUsage
    return yield* withAbortSignal((signal) =>
      diagnose({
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
  }
)
