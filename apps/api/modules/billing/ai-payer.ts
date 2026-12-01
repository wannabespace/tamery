import type { ChatProvider } from '@tamery/ai/models'
import { TAMERY_ACCOUNT } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import type { AiUsageScope } from '@tamery/ai/usage'
import type { PaidCallsBusy } from '@tamery/shared/errors/billing'
import type { TelemetryOptions } from 'ai'
import { Cause, Effect, Exit, Option } from 'effect'

import type { AiUsage } from './ai-usage'
import type { Credits } from './credits'

type Scope = Omit<AiUsageScope, 'free' | 'ownKey'>

export const isTamery = (provider: ChatProvider) =>
  provider.key === TAMERY_ACCOUNT

const getPayer = (provider: ChatProvider) => ({
  free: !!provider.free,
  ownKey: !isTamery(provider),
})

export const getAiPayer = (
  aiUsage: AiUsage['Service'],
  credits: Credits['Service'],
  userId: string,
  providers: readonly [ChatProvider, ...ChatProvider[]]
) => {
  const telemetry = (scope: Scope, answering: () => ChatProvider) =>
    aiUsage.telemetry({ ...scope, ...getPayer(answering()) }, () =>
      getPayer(answering())
    )
  return {
    /** WARN(contract): Tries providers in order: `null` skips one, a failure moves on, first success wins; Tamery takes a slot outside a turn, free Tamery answers only in one. */
    answer: <A, E, R>(
      scope: Scope,
      attempt: (
        provider: ChatProvider,
        telemetry: TelemetryOptions
      ) => Effect.Effect<A, E, R> | null,
      options?: { inTurn: true }
    ) =>
      Effect.gen(function* answer() {
        let failure: Exit.Failure<A, E | PaidCallsBusy> | null = null
        for (const provider of providers) {
          const run =
            (!provider.free || options?.inTurn) &&
            attempt(
              provider,
              telemetry(scope, () => provider)
            )
          if (!run) {
            continue
          }
          const exit = yield* Effect.exit(
            isTamery(provider) && !options?.inTurn
              ? credits.inPaidSlot(userId, run)
              : run
          )
          if (Exit.isSuccess(exit)) {
            return Option.some(exit.value)
          }
          failure = exit
          yield* logProviderError(
            `${scope.feature} on ${provider.kind}`,
            Cause.squash(exit.cause)
          )
        }
        return failure
          ? yield* Effect.failCause(failure.cause)
          : Option.none<A>()
      }),
    providers,
    recordJev:
      (scope: Scope, provider: ChatProvider) =>
      (usage: Parameters<typeof aiUsage.recordPriced>[1]) =>
        aiUsage.recordPriced({ ...scope, ...getPayer(provider) }, usage),
    telemetry,
  }
}

export type AiPayer = ReturnType<typeof getAiPayer>
