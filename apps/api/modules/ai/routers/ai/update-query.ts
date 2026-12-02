import { updateQuery as runUpdateQuery } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { withAbortSignal } from '~/lib/abort-signal'
import { CurrentSession, Payer } from '~/rpc/context'

import { providerFailed } from '../../provider-failed'
import type { UpdateQueryPayload } from '../../rpcs'

export const updateQuery = Effect.fn('ai.updateQuery')(function* updateQuery(
  input: typeof UpdateQueryPayload.Type
) {
  const { user } = yield* CurrentSession
  const payer = yield* Payer
  return yield* withAbortSignal((signal) =>
    runUpdateQuery({
      connectionType: input.type,
      context: input.context,
      editor: input.editor,
      images: input.images.map(
        ({ data, type }) => new File([Uint8Array.from(data)], 'image', { type })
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
