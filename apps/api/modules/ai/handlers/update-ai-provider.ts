import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect, Equal } from 'effect'

import { AiProviders, getAiKey } from '~/modules/billing'
import { Db } from '~/platform/db'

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
        if (!row) {
          return
        }
        const next = {
          baseUrl: input.baseUrl ?? row.baseUrl,
          key: input.key ?? row.key,
          model: input.model ?? row.model,
        }
        const key = getAiKey({ ...row, ...next })
        if (!key) {
          return
        }
        const changed = !Equal.equals(key, getAiKey(row))
        if (changed) {
          yield* verifyAiProvider(key)
        }
        yield* aiProviders.update(user.id, row.id, {
          name: input.name,
          ...(changed && {
            ...next,
            enabled: true,
            status: null,
            statusAt: new Date(),
          }),
        })
      }).pipe(Db.orDie)
  })
)
