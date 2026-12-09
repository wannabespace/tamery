import { Effect } from 'effect'
import { useState } from 'react'

import { signIn } from '~/core/auth/sign-in'
import { runtime } from '~/core/runtime'

const SIGN_IN_FAILED = "Signing in didn't finish. Try again."

const attempt = signIn().pipe(
  Effect.as(null),
  Effect.catchTag('SignInCancelled', () => Effect.succeed(null)),
  Effect.catch(() => Effect.succeed(SIGN_IN_FAILED))
)

export const useSignIn = () => {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return {
    error,
    isPending,
    signIn: async () => {
      setIsPending(true)
      setError(null)
      setError(await runtime.runPromise(attempt))
      setIsPending(false)
    },
  }
}
