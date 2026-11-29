import { passkeyClient } from '@better-auth/passkey/client'
import { type } from 'arktype'
import {
  inferAdditionalFields,
  organizationClient,
  twoFactorClient,
} from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import { Result } from 'better-result'
import { useSubscription } from 'seitu/react'
import { createWebStorageValue } from 'seitu/web'
import { toast } from 'sonner'

import { deviceEncryption } from './device-encryption'
import {
  history,
  isAuthLocation,
  lastLocationStorageValue,
} from './last-location'
import { posthog } from './posthog'
import { API_QUERY_KEY, queryClient } from './query-client'
import { apiUrl } from './urls'

const BEARER_TOKEN_KEY = 'tamery.bearer_token'
const SESSION_CACHE_KEY = 'tamery.session'

export const bearerToken = createWebStorageValue({
  defaultValue: null,
  key: BEARER_TOKEN_KEY,
  schema: type('string | null'),
  type: 'localStorage',
})

export const successAuthToast = (newUser: boolean) => {
  toast.success(
    newUser
      ? "Welcome to Tamery! We're excited to help you manage your connections with ease. Get started by creating your first connection."
      : 'Welcome back! Your connections are ready for you.',
    {
      duration: 10_000,
      position: 'top-center',
    }
  )
}

export const authClient = createAuthClient({
  basePath: '/auth',
  baseURL: apiUrl,
  fetchOptions: {
    auth: {
      token: () => bearerToken.get() ?? undefined,
      type: 'Bearer',
    },
    headers: {
      'x-desktop': JSON.stringify(!!window.electron),
    },
    onError({ error }) {
      if (error.status === 401 && !isAuthLocation()) {
        fullSignOut()
      }
    },
    // oxlint-disable-next-line tamery/no-comments
    // Only this header carries the signed token: a sign-in body holds the raw one, and toggling 2FA replaces the session.
    onSuccess({ response }) {
      const token = response.headers.get('set-auth-token')

      if (token && token !== bearerToken.get()) {
        bearerToken.set(token)
        void restartDesktopMachine(token)
      }
    },
  },
  plugins: [
    organizationClient(),
    twoFactorClient(),
    passkeyClient(),
    inferAdditionalFields({
      user: { chatCompactAt: { required: false, type: 'number' } },
    }),
  ],
})

const sessionCache = createWebStorageValue({
  defaultValue: null,
  key: SESSION_CACHE_KEY,
  schema: type('object | null').as<typeof authClient.$Infer.Session | null>(),
  type: 'localStorage',
})

const withoutToken = (data: typeof authClient.$Infer.Session | null) =>
  data && { ...data, session: { ...data.session, token: '' } }

// oxlint-disable-next-line tamery/no-comments
// Before hydrating: an offline boot never emits the session atom that would strip the token.
sessionCache.set(withoutToken(sessionCache.get()))
// oxlint-disable-next-line tamery/no-comments
// Must run before anything subscribes; hydrateSession only fills an empty atom.
authClient.hydrateSession(sessionCache.get())
authClient.$store.atoms.session?.listen(({ data }) =>
  sessionCache.set(withoutToken(data))
)

const restartDesktopMachine = async (token: string) => {
  const user = sessionCache.get()?.user

  if (user) {
    await window.electron?.machine.renew({
      email: user.email,
      id: user.id,
      token,
    })
  }
}

export const getSessionUser = async () => {
  const user = sessionCache.get()?.user

  if (user) {
    return user
  }

  // oxlint-disable-next-line no-restricted-properties -- getSessionUser's network fallback when the cache is empty
  const session = await Result.tryPromise(() => authClient.getSession())

  return session.unwrapOr(null)?.data?.user
}

// oxlint-disable-next-line tamery/no-comments
// Not the better-auth session atom: it keeps the user until the post-sign-out refetch lands.
export const useIsSignedIn = () =>
  useSubscription(sessionCache, { selector: (session) => !!session })

export const isSignedIn = async () => !!(await getSessionUser())

export const fullSignOut = async () => {
  const [
    { cleanCollections },
    { clearDb },
    { subscriptionsCache },
    { machine },
  ] = await Promise.all([
    import('~/core/collections'),
    import('./sync'),
    import('~/core/user/use-subscription'),
    import('~/core/runtime/machine/machine'),
  ])

  await Promise.all([
    machine.unpairAll(),
    machine.forgetThisComputer(bearerToken.get()),
  ])

  // oxlint-disable-next-line tamery/no-comments
  // Before revoking the session: a sync loop still running reconnects into a 401.
  await cleanCollections()
  await authClient.signOut()
  bearerToken.clear()
  sessionCache.clear()
  lastLocationStorageValue.clear()

  if (!isAuthLocation()) {
    history.push('/auth')
  }

  subscriptionsCache.clear()
  posthog.reset()
  queryClient.removeQueries({ queryKey: [API_QUERY_KEY] })
  await Promise.all([clearDb(), deviceEncryption.reset()])
}
