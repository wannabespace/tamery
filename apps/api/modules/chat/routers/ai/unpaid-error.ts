import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'

import type { AiProviderRow, Subscription } from '~/modules/billing'

/** WARN(sync): Unpinned, it answers what `paidAiMiddleware` does, so a question restarted on reopen fails like one just sent. */
export const getUnpaidError = (
  context: { aiProviders: AiProviderRow[] | null; subscription: Subscription },
  providerId?: string
) => {
  const offered =
    providerId === undefined
      ? context.aiProviders
      : (context.aiProviders?.filter(({ id }) => id === providerId) ?? [])
  if (providerId !== undefined && offered?.[0]?.kind !== 'tamery') {
    return new PinnedProviderUnavailable()
  }
  return !offered ||
    (!!context.subscription && offered.some(({ kind }) => kind === 'tamery'))
    ? new AiBudgetSpent()
    : new NoAiProvider()
}
