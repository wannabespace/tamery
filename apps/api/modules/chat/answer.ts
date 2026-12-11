import type { FailedProvider } from '@tamery/ai/message'
import { failureReason } from '@tamery/ai/message'
import type { AiAccess } from '@tamery/api-contract/context'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'
import { BadRequest, Conflict } from '@tamery/shared/errors/http'
import { Stream } from 'effect'

export const invalidMessages = () =>
  new BadRequest({ message: 'Invalid messages' })

export const busy = () =>
  new Conflict({ message: 'This chat is already generating an answer.' })

export const goneOn = () =>
  new Conflict({ message: 'This chat went on since it paused.' })

/** WARN(sync): Unpinned, it answers what `PaidAi` does, so a question restarted on reopen fails like one just sent. */
export const getUnpaidError = (
  access: Pick<AiAccess['Service'], 'aiProviders' | 'subscription'>,
  providerId?: string,
  failed: readonly FailedProvider[] = []
) => {
  const offered =
    providerId === undefined
      ? access.aiProviders
      : (access.aiProviders?.filter(({ id }) => id === providerId) ?? [])
  const unpaid = () => {
    if (providerId !== undefined && offered?.[0]?.kind !== 'tamery') {
      return PinnedProviderUnavailable
    }
    return !offered ||
      (!!access.subscription && offered.some(({ kind }) => kind === 'tamery'))
      ? AiBudgetSpent
      : NoAiProvider
  }
  const Unpaid = unpaid()
  const { message } = new Unpaid()
  const named = failed
    .map((provider) => `${provider.name} ${failureReason(provider)}`)
    .join(', ')
  return new Unpaid({ message: named ? `${named}. ${message}` : message })
}

export const fromAnswer = <A>(answer: ReadableStream<A> | null) =>
  answer
    ? Stream.fromReadableStream({
        evaluate: () => answer,
        onError: (cause) => cause,
      }).pipe(Stream.orDie)
    : Stream.empty
