import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'

import type { AiAccess } from '~/rpc/context'

/** WARN(sync): Unpinned, it answers what `PaidAi` does, so a question restarted on reopen fails like one just sent. */
export const getUnpaidError = (
  access: Pick<AiAccess['Service'], 'aiProviders' | 'subscription'>,
  providerId?: string
) => {
  const offered =
    providerId === undefined
      ? access.aiProviders
      : (access.aiProviders?.filter(({ id }) => id === providerId) ?? [])
  if (providerId !== undefined && offered?.[0]?.kind !== 'tamery') {
    return new PinnedProviderUnavailable()
  }
  return !offered ||
    (!!access.subscription && offered.some(({ kind }) => kind === 'tamery'))
    ? new AiBudgetSpent()
    : new NoAiProvider()
}
