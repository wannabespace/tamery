import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { challenge } from '@tamery/shared/auth/challenge'
import { title } from '@tamery/shared/format/title'
import { Button } from '@tamery/ui/components/button'
import { AuthSidePanel } from '@tamery/ui/components/custom/auth-side-panel'
import { skipToken, useMutation, useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { Effect, Option, Stream } from 'effect'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'

import { TitleBar } from '~/components/title-bar'
import { posthog } from '~/core/analytics/posthog'
import { ApiClient } from '~/core/api/api'
import { rpc } from '~/core/api/rpc'
import {
  authClient,
  bearerToken,
  isSignedIn,
  successAuthToast,
} from '~/core/auth/auth'
import { lastLocationStorageValue } from '~/core/auth/last-location'
import { runtime } from '~/core/runtime/runtime'

const signInUrl = (type: 'web' | 'desktop') => {
  const verifier = challenge.generateVerifier()
  const codeChallenge = challenge.generateCode(verifier)

  return {
    verifier,
    codeChallenge,
    url: `${import.meta.env.VITE_PUBLIC_MAIN_URL}/deep/sign-in?codeChallenge=${codeChallenge}&type=${type}`,
  }
}

const AuthPage = () => {
  const router = useRouter()
  const { refetch } = authClient.useSession()
  const [verifier, setVerifier] = useState<string | null>(null)
  const [codeChallenge, setCodeChallenge] = useState<string | null>(null)

  const {
    error: exchangeError,
    mutate: exchange,
    reset: resetExchange,
  } = useMutation(
    rpc.ExchangeSignInChallenge.mutationOptions({
      onSuccess: async (exchangeData) => {
        bearerToken.set(exchangeData.token)
        await refetch()
        await router.navigate({ href: lastLocationStorageValue.get() ?? '/' })
        posthog.capture('signed_in')
        successAuthToast(!!exchangeData.newUser)
      },
    })
  )

  const startSignIn = useMutation({
    onMutate: () => resetExchange(),
    mutationFn: async () => {
      const signIn = signInUrl(window.electron ? 'desktop' : 'web')

      if (!window.electron) {
        location.assign(signIn.url)
        return
      }

      // WARN(race): The confirm page refuses a challenge no device listens for, so open the browser only once this listens.
      await runtime.runPromise(
        Stream.runHead(
          Stream.unwrap(
            ApiClient.pipe(
              Effect.map((api) =>
                api.ListenSignInChallenge({
                  codeChallenge: signIn.codeChallenge,
                })
              )
            )
          )
        )
      )

      setVerifier(signIn.verifier)
      setCodeChallenge(signIn.codeChallenge)
      window.open(signIn.url, '_blank')
    },
  })

  const { data, error } = useQuery({
    queryFn: codeChallenge
      ? ({ signal }) =>
          runtime.runPromise(
            Stream.unwrap(
              ApiClient.pipe(
                Effect.map((api) =>
                  api.ListenSignInChallenge({ codeChallenge })
                )
              )
            ).pipe(
              Stream.takeUntil(({ ready }) => ready),
              Stream.runLast,
              Effect.map(Option.getOrNull)
            ),
            { signal }
          )
      : skipToken,
    queryKey: ['sign-in-challenge', codeChallenge],
  })

  const isWaiting = !!codeChallenge && !data?.ready && !error

  const cancelSignIn = () => {
    setVerifier(null)
    setCodeChallenge(null)
    posthog.capture('sign_in_cancelled')
  }

  const failure = error ?? startSignIn.error ?? exchangeError

  useEffect(() => {
    if (!data?.ready || !codeChallenge || !verifier) {
      return
    }

    exchange({ codeChallenge, verifier })
  }, [data, exchange, codeChallenge, verifier])

  return (
    <>
      {window.electron && <TitleBar className="traffic-lights:mb-0 -mb-10" />}
      <div className="relative grid flex-1 overflow-hidden lg:grid-cols-2">
        <AuthSidePanel />
        <div className="relative flex flex-col overflow-hidden px-4 py-6">
          <div className="relative m-auto flex w-full max-w-87.5 flex-1 flex-col justify-center">
            <motion.img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt=""
              className="mb-8 size-12 will-change-transform"
              initial={{
                opacity: 0,
                transform: 'translateY(10px)',
                filter: 'blur(4px)',
              }}
              animate={{
                opacity: 1,
                transform: 'translateY(0)',
                filter: 'none',
              }}
              transition={{ duration: 0.4, delay: 0.5 }}
            />
            <motion.div
              className="will-change-transform"
              initial={{
                opacity: 0,
                transform: 'translateY(10px)',
                filter: 'blur(4px)',
              }}
              animate={{
                opacity: 1,
                transform: 'translateY(0)',
                filter: 'none',
              }}
              transition={{ duration: 0.4, delay: 0.35 }}
            >
              <h1 className="text-foreground text-2xl font-semibold tracking-tight">
                Sign in to continue
              </h1>
              <p className="text-muted-foreground mt-2 mb-8">
                Sync your connections, queries, and chats across every device.
              </p>
            </motion.div>
            <motion.div
              className="will-change-transform"
              initial={{
                opacity: 0,
                transform: 'translateY(10px)',
                filter: 'blur(4px)',
              }}
              animate={{
                opacity: 1,
                transform: 'translateY(0)',
                filter: 'none',
              }}
              transition={{ duration: 0.4, delay: 0.2 }}
            >
              <Button
                className="mb-2 w-full"
                size="lg"
                onClick={() => startSignIn.mutate()}
              >
                {isWaiting ? (
                  <span className="animate-pulse">Waiting for sign in...</span>
                ) : (
                  'Sign In'
                )}
              </Button>
              <div className="mb-2 flex min-h-11 flex-col items-center gap-1">
                {isWaiting && (
                  <>
                    <p className="text-muted-foreground text-center text-xs">
                      Continue in your browser.
                    </p>
                    <Button
                      variant="link-muted"
                      size="xs"
                      onClick={cancelSignIn}
                    >
                      Cancel
                    </Button>
                  </>
                )}
              </div>
            </motion.div>
            {failure && (
              <div className="text-muted-foreground flex items-center gap-2 text-sm">
                <HugeiconsIcon
                  icon={Alert02Icon}
                  strokeWidth={2}
                  className="text-destructive size-4"
                />
                {failure.message}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

export const Route = createFileRoute('/auth')({
  component: AuthPage,
  head: () => ({
    meta: [{ title: title('Sign in') }],
  }),
  beforeLoad: async () => {
    if (window.electron) {
      return
    }

    if (await isSignedIn()) {
      throw redirect({ to: '/' })
    }

    throw redirect({ href: signInUrl('web').url })
  },
})
