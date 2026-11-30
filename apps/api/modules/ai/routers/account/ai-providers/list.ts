import { Effect } from 'effect'

import { AiProviders, Credits } from '~/modules/billing'
import { orpc, permissionsMiddleware } from '~/orpc'

const VISIBLE_CHARS = 4

export const list = orpc
  .use(permissionsMiddleware)
  .effect(function* listHandler({ context }) {
    const rows = yield* Effect.andThen(AiProviders, (aiProviders) =>
      aiProviders.list(context.user.id)
    )
    const tameryReady =
      !!context.subscription &&
      (yield* Effect.andThen(Credits, (credits) =>
        credits.canUseAi(context.user.id, context.subscription)
      ))
    return rows.map(({ baseUrl, key, ...row }) => ({
      agentId: row.agentId,
      enabled: row.enabled,
      end: key?.slice(-VISIBLE_CHARS) ?? null,
      family: row.family,
      host: (baseUrl && URL.parse(baseUrl)?.host) ?? null,
      id: row.id,
      kind: row.kind,
      model: row.model,
      name: row.name,
      status:
        row.kind === 'tamery' && context.subscription && !tameryReady
          ? ('limited' as const)
          : row.status,
      statusAt: row.statusAt,
    }))
  })
