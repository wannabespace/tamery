import { passkeyClient } from '@better-auth/passkey/client'
import {
  inferAdditionalFields,
  organizationClient,
  twoFactorClient,
} from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import { useSubscription } from 'seitu/react'
import { createWebStorageValue } from 'seitu/web'
import { toast } from 'sonner'
import { z } from 'zod'

import { posthog } from '../analytics/posthog'
import { API_QUERY_KEY, queryClient } from '../api/query-client'
import { apiUrl } from '../api/urls'
import {
  history,
  isAuthLocation,
  lastLocationStorageValue,
} from './last-location'
import { isSessionExpiredError } from './session-error'

const BEARER_TOKEN_KEY = 'tamery.bearer_token'
const SESSION_CACHE_KEY = 'tamery.session'

export const bearerToken = createWebStorageValue({
  defaultValue: null,
  key: BEARER_TOKEN_KEY,
  schema: z.string().nullable(),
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
      if (isSessionExpiredError(error) && !isAuthLocation()) {
        fullSignOut()
      }
    },
    // WARN(engine): Only this header carries the signed token: a sign-in body holds the raw one, and toggling 2FA replaces the session.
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
      user: { chatCompactPercent: { required: false, type: 'number' } },
    }),
  ],
})

const sessionCache = createWebStorageValue({
  defaultValue: null,
  key: SESSION_CACHE_KEY,
  schema: z
    .looseObject({})
    .nullable()
    .pipe(z.custom<typeof authClient.$Infer.Session | null>()),
  type: 'localStorage',
})

const withoutToken = (data: typeof authClient.$Infer.Session | null) =>
  data && { ...data, session: { ...data.session, token: '' } }

// WARN(race): Before hydrating: an offline boot never emits the session atom that strips the token.
sessionCache.set(withoutToken(sessionCache.get()))
// WARN(race): Before anything subscribes: hydrateSession only fills an empty atom.
authClient.hydrateSession(sessionCache.get())
authClient.$store.atoms.session?.listen(({ data }) =>
  sessionCache.set(withoutToken(data))
)

const restartDesktopMachine = async (token: string) => {
  const user = sessionCache.get()?.user
  await window.electron?.acp.host(token)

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
  const session = await authClient.getSession().catch(() => null)

  return session?.data?.user
}

// WARN(engine): Not the better-auth session atom: it keeps the user until the post-sign-out refetch lands.
export const useIsSignedIn = () =>
  useSubscription(sessionCache, { selector: (session) => !!session })

export const isSignedIn = async () => !!(await getSessionUser())

export const fullSignOut = async (returnTo?: string) => {
  const [
    { cleanCollections },
    { clearDb },
    { subscriptionsCache },
    { machine },
    { runtime },
    { resetDeviceEncryption },
  ] = await Promise.all([
    import('~/core/collections'),
    import('../storage/sync'),
    import('~/core/user/use-subscription'),
    import('~/core/runtime/machine/machine'),
    import('../runtime/runtime'),
    import('../storage/device-encryption'),
  ])

  await Promise.all([
    machine.unpairAll(),
    machine.forgetThisComputer(bearerToken.get()),
    window.electron?.acp.host(null),
    window.electron?.acp.forgetLimits(),
    window.electron?.agentActivity.clear(),
  ])

  // WARN(race): Before signOut: a still-running sync loop reconnects into a 401.
  await cleanCollections()
  await authClient.signOut()
  bearerToken.clear()
  sessionCache.clear()
  if (returnTo) {
    lastLocationStorageValue.set(returnTo)
  } else {
    lastLocationStorageValue.clear()
  }

  if (!isAuthLocation()) {
    history.push('/auth')
  }

  subscriptionsCache.clear()
  posthog.reset()
  queryClient.removeQueries({ queryKey: [API_QUERY_KEY] })
  await Promise.all([clearDb(), runtime.runPromise(resetDeviceEncryption)])
}
