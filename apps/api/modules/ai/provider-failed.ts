import { ProviderErrorSchema } from '@tamery/ai/errors'
import { logProviderError } from '@tamery/ai/provider-error'
import { Effect, Schema } from 'effect'

const isProviderError = Schema.is(ProviderErrorSchema)

// WARN(contract): Matches defects: `usage.metered` runs only calls that cannot fail, so every feature dies with its provider error first.
export const providerFailed = <F>(operation: string, fail: () => F) =>
  Effect.catchDefect((defect) =>
    isProviderError(defect)
      ? Effect.andThen(logProviderError(operation, defect), Effect.fail(fail()))
      : Effect.die(defect)
  )
