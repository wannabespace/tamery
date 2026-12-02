import { Effect } from 'effect'

import { AiProviders, Credits } from '~/modules/billing'
import { orpc, permissionsMiddleware } from '~/orpc'

const VISIBLE_CHARS = 4

export const list = orpc
  .use(permissionsMiddleware)
  .effect(function* listHandler({ context }) {
    const aiProviders = yield* AiProviders
    const credits = yield* Credits
    const [rows, tameryPays] = yield* Effect.all(
      [
        aiProviders.list(context.user.id),
        credits.canUseAi(context.user.id, context.subscription),
      ],
      { concurrency: 'unbounded' }
    )
    const tameryStatus = context.subscription
      ? ('limited' as const)
      : ('needs-plan' as const)
    return rows.map(({ baseUrl, key, ...row }) => ({
      ...row,
      end:
        row.kind !== 'endpoint' && key && key.length > VISIBLE_CHARS * 2
          ? key.slice(-VISIBLE_CHARS)
          : null,
      host: (baseUrl && URL.parse(baseUrl)?.host) ?? null,
      status: row.kind === 'tamery' && !tameryPays ? tameryStatus : row.status,
    }))
  })
