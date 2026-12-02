import type { FailedProvider } from '@tamery/ai/message'
import {
  AI_PROVIDER_STATUSES,
  MAX_AI_PROVIDERS,
} from '@tamery/shared/ai-provider'
import { Schema } from 'effect'

import type { AiProviderRow } from '~/modules/billing'

export const FailedAgents = Schema.Array(
  Schema.Struct({
    id: Schema.String.check(Schema.isUUID(7)),
    status: Schema.Literals(AI_PROVIDER_STATUSES),
  })
).check(Schema.isMaxLength(MAX_AI_PROVIDERS))

/** WARN(security): Only an agent's id and status come from the window; its name comes from the user's own row, and an id that is none of their agents is dropped. */
export const namedAgents = (
  rows: readonly AiProviderRow[] | null | undefined,
  failed: readonly Pick<FailedProvider, 'id' | 'status'>[] = []
): FailedProvider[] =>
  failed.flatMap(({ id, status }) => {
    const row = rows?.find((provider) => provider.id === id)
    return row?.kind === 'agent'
      ? [{ id, kind: 'agent' as const, name: row.name, status }]
      : []
  })
