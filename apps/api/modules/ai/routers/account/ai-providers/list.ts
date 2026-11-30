import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { orpc, permissionsMiddleware } from '~/orpc'

const VISIBLE_CHARS = 4

export const list = orpc
  .use(permissionsMiddleware)
  .effect(function* listHandler({ context }) {
    const aiProviders = yield* AiProviders
    const [rows, tameryPays] = yield* Effect.all(
      [
        aiProviders.list(context.user.id),
        aiProviders.tameryPays(context.user.id, context.subscription),
      ],
      { concurrency: 'unbounded' }
    )
    return rows.map(({ baseUrl, key, ...row }) => ({
      agentId: row.agentId,
      enabled: row.enabled,
      end:
        row.kind !== 'endpoint' && key && key.length > VISIBLE_CHARS * 2
          ? key.slice(-VISIBLE_CHARS)
          : null,
      family: row.family,
      host: (baseUrl && URL.parse(baseUrl)?.host) ?? null,
      id: row.id,
      kind: row.kind,
      model: row.model,
      name: row.name,
      status:
        row.kind === 'tamery' && !tameryPays
          ? ('limited' as const)
          : row.status,
      statusAt: row.statusAt,
    }))
  })
