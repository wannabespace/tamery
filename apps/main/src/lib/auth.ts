import { passkeyClient } from '@better-auth/passkey/client'
import { SSR_SESSION_HEADER } from '@tamery/shared/constants'
import { hasSessionCookie } from '@tamery/shared/session-cookie'
import { queryOptions } from '@tanstack/react-query'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import {
  emailOTPClient,
  lastLoginMethodClient,
  organizationClient,
  twoFactorClient,
} from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

const GET_SESSION_PATH = '/auth/get-session'

const getAuthHeadersIsomorphic = createIsomorphicFn()
  .server(() => {
    const request = getRequest()

    return {
      cookie: request.headers.get('cookie') ?? '',
      'user-agent': request.headers.get('user-agent') ?? '',
    }
  })
  .client(() => ({}))

const noServerSession = createIsomorphicFn()
  .server(() => !hasSessionCookie(getRequest().headers.get('cookie')))
  .client(() => false)

const ssrSessionSecret = createIsomorphicFn()
  .server(() => process.env.SSR_SHARED_SECRET ?? '')
  .client(() => '')

const isGetSessionUrl = (input: RequestInfo | URL) => {
  const raw =
    typeof input === 'string' || input instanceof URL ? input : input.url
  const pathname =
    typeof raw === 'string' ? (URL.parse(raw)?.pathname ?? '') : raw.pathname

  return pathname === GET_SESSION_PATH
}

const authFetch = (
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> => {
  if (!isGetSessionUrl(input)) {
    return fetch(input, init)
  }

  if (noServerSession()) {
    return Promise.resolve(Response.json(null))
  }

  const secret = ssrSessionSecret()

  if (!secret) {
    return fetch(input, init)
  }

  const headers = new Headers(init?.headers)
  headers.set(SSR_SESSION_HEADER, secret)

  return fetch(input, { ...init, headers })
}

export const authClient = createAuthClient({
  basePath: '/auth',
  baseURL: import.meta.env.VITE_PUBLIC_API_URL,
  fetchOptions: {
    customFetchImpl: authFetch,
    onRequest: (request) => {
      const headers = getAuthHeadersIsomorphic()

      for (const [key, value] of Object.entries(headers)) {
        request.headers.set(key, value)
      }

      return request
    },
  },
  plugins: [
    organizationClient(),
    twoFactorClient(),
    emailOTPClient(),
    lastLoginMethodClient(),
    passkeyClient(),
  ],
})

// WARN: Dropped only on Better Auth's session signal: a session change outside the auth client must remove it too.
export const sessionQueryOptions = queryOptions({
  queryFn: () => authClient.getSession(),
  queryKey: ['session'],
  staleTime: ({ state }) => (state.data?.data?.user ? 'static' : 0),
})

const LAST_USED_LOGIN_METHOD_COOKIE = 'better-auth.last_used_login_method'

export const getLastUsedLoginMethod = createIsomorphicFn()
  .server(() => {
    const cookie = getRequest().headers.get('cookie') ?? ''
    const match = cookie.match(
      new RegExp(
        `(?:^|; )${LAST_USED_LOGIN_METHOD_COOKIE}=(?<value>[^;]+)`,
        'u'
      )
    )

    const value = match?.groups?.value
    return value ? decodeURIComponent(value) : null
  })
  .client(() => authClient.getLastUsedLoginMethod())
