import type { ChatProvider } from '@tamery/ai/models'
import { TAMERY_ACCOUNT } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import type { AiUsageScope } from '@tamery/ai/usage'
import type { PaidCallsBusy } from '@tamery/shared/errors/billing'
import type { TelemetryOptions } from 'ai'
import { Cause, Effect, Exit, Option } from 'effect'

import type { AiUsage } from './ai-usage'
import type { Credits } from './credits'

type Scope = Omit<AiUsageScope, 'ownKey'>

export const isTamery = (provider: ChatProvider) =>
  provider.key === TAMERY_ACCOUNT

export const getAiPayer = (
  aiUsage: AiUsage['Service'],
  credits: Credits['Service'],
  userId: string,
  providers: readonly [ChatProvider, ...ChatProvider[]]
) => {
  const telemetry = (scope: Scope, answering: () => ChatProvider) =>
    aiUsage.telemetry(
      { ...scope, ownKey: !isTamery(answering()) },
      () => !isTamery(answering())
    )
  return {
    /** WARN: Tries the providers in the user's order: `attempt` returns `null` for one that cannot do the feature, a failure goes on to the next, and the first success is the answer (`None` when none could). Tamery takes a paid slot of its own unless the caller runs inside a turn that holds one. */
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
          const run = attempt(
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
        aiUsage.recordPriced({ ...scope, ownKey: !isTamery(provider) }, usage),
    telemetry,
  }
}

export type AiPayer = ReturnType<typeof getAiPayer>
