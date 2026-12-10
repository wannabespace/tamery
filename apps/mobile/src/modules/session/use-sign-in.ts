import { useMutation } from '@tanstack/react-query'
import { Effect } from 'effect'

import { posthog } from '~/core/analytics/posthog'
import { signIn } from '~/core/auth/sign-in'
import { runtime } from '~/core/runtime'

const SIGN_IN_FAILED = "Signing in didn't finish. Try again."

export const useSignIn = () => {
  const { error, isPending, mutate } = useMutation({
    mutationFn: () =>
      runtime.runPromise(
        signIn().pipe(Effect.catchTag('SignInCancelled', () => Effect.void))
      ),
    onError: (failure) => {
      void posthog.captureException(failure)
    },
  })
  return {
    error: error ? SIGN_IN_FAILED : null,
    isPending,
    signIn: () => mutate(),
  }
}
