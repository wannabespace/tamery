import type { FailedProvider } from '@tamery/ai/message'

import type { AiProviderRow } from '~/modules/billing'

/** WARN(security): Only an agent's id and status come from the window; its name comes from the user's own row, and an id that is none of their agents is dropped. */
export const namedAgents = (
  rows: readonly AiProviderRow[] | null,
  failed: readonly Pick<FailedProvider, 'id' | 'status'>[] = []
): FailedProvider[] =>
  failed.flatMap(({ id, status }) => {
    const row = rows?.find((provider) => provider.id === id)
    return row?.kind === 'agent'
      ? [{ id, kind: 'agent' as const, name: row.name, status }]
      : []
  })
