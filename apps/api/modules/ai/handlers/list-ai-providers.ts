import { AiRpcs } from '@tamery/api-contract/ai'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { AiProviders, Credits } from '~/modules/billing'
import { Db } from '~/platform/db'

const VISIBLE_CHARS = 4

export const listAiProvidersHandler = AiRpcs.toLayerHandler(
  'ListAiProviders',
  Effect.gen(function* makeListAiProviders() {
    const aiProviders = yield* AiProviders
    const credits = yield* Credits
    return () =>
      Effect.gen(function* list() {
        const { user } = yield* CurrentSession
        const { subscription } = yield* AiAccess
        const [rows, tameryPays] = yield* Effect.all(
          [aiProviders.list(user.id), credits.canUseAi(user.id, subscription)],
          { concurrency: 'unbounded' }
        )
        const tameryStatus = subscription
          ? ('limited' as const)
          : ('needs-plan' as const)
        return rows.map(({ key, ...row }) => ({
          ...row,
          end:
            row.kind !== 'endpoint' && key && key.length > VISIBLE_CHARS * 2
              ? key.slice(-VISIBLE_CHARS)
              : null,
          status:
            row.kind === 'tamery' && !tameryPays ? tameryStatus : row.status,
        }))
      }).pipe(Db.orDie)
  })
)
