import type { AiAccess } from '@tamery/api-contract/context'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'
import { BadRequest, Conflict } from '@tamery/shared/errors/http'
import { Stream } from 'effect'

export const invalidMessages = () =>
  new BadRequest({ message: 'Invalid messages' })

export const busy = () =>
  new Conflict({ message: 'This chat is already generating an answer.' })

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

export const fromAnswer = <A>(answer: ReadableStream<A> | null) =>
  answer
    ? Stream.fromReadableStream({
        evaluate: () => answer,
        onError: (cause) => cause,
      }).pipe(Stream.orDie)
    : Stream.empty
