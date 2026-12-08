import type { AiKey } from '@tamery/ai/models'
import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'

import { verifyAiProvider } from '../verify-ai-provider'

export const updateAiProviderHandler = AiRpcs.toLayerHandler(
  'UpdateAiProvider',
  Effect.gen(function* makeUpdateAiProvider() {
    const aiProviders = yield* AiProviders
    return (input) =>
      Effect.gen(function* update() {
        const { user } = yield* CurrentSession
        const row = (yield* aiProviders.list(user.id)).find(
          ({ id }) => id === input.id
        )
        if (!row || row.kind === 'agent' || row.kind === 'tamery') {
          return
        }
        const key = input.key ?? row.key
        const verified: AiKey =
          row.kind === 'endpoint'
            ? {
                baseUrl: input.baseUrl ?? row.baseUrl ?? '',
                key,
                model: input.model ?? row.model ?? '',
                provider: row.kind,
              }
            : { key: key ?? '', provider: row.kind }
        const changed =
          key !== row.key ||
          (verified.provider === 'endpoint' &&
            (verified.baseUrl !== row.baseUrl || verified.model !== row.model))
        if (changed) {
          yield* verifyAiProvider(verified)
        }
        yield* aiProviders.update(user.id, row.id, {
          name: input.name,
          ...(changed && {
            baseUrl: verified.provider === 'endpoint' ? verified.baseUrl : null,
            enabled: true,
            key: verified.key,
            model: verified.provider === 'endpoint' ? verified.model : null,
            status: null,
            statusAt: new Date(),
          }),
        })
      })
  })
)
