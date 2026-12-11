import type { FailedProvider } from '@tamery/ai/message'
import { AI_KEY_PROVIDERS, CUSTOM_ENDPOINT } from '@tamery/shared/ai/provider'

import type { AiProviderRow } from '~/modules/billing'

/** WARN(security): Only id and status come from the window, the name from the user's own row; other ids, and Tamery credits (status means credits), are dropped. */
export const namedAgents = (
  rows: readonly AiProviderRow[] | null,
  failed: readonly Pick<FailedProvider, 'id' | 'status'>[] = []
): FailedProvider[] =>
  failed.flatMap(({ id, status }): FailedProvider[] => {
    const row = rows?.find((provider) => provider.id === id)
    if (!row || row.kind === 'tamery') {
      return []
    }
    if (row.kind === 'agent') {
      return [{ id, kind: row.kind, name: row.name, status }]
    }
    const name =
      row.name ??
      (row.kind === 'endpoint' ? CUSTOM_ENDPOINT : AI_KEY_PROVIDERS[row.kind])
    return [{ id, kind: row.kind, name, status }]
  })
