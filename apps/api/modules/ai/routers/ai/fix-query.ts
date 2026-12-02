import { fixQuery as runFixQuery } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { withAbortSignal } from '~/lib/abort-signal'
import { CurrentSession, Payer } from '~/rpc/context'

import { providerFailed } from '../../provider-failed'
import type { FixQueryPayload } from '../../rpcs'

export const fixQuery = Effect.fn('ai.fixQuery')(function* fixQuery(
  input: typeof FixQueryPayload.Type
) {
  const { user } = yield* CurrentSession
  const payer = yield* Payer
  return yield* withAbortSignal((signal) =>
    runFixQuery({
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
