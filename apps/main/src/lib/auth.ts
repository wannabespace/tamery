import { passkeyClient } from '@better-auth/passkey/client'
import { AUTH_COOKIE_PREFIX } from '@tamery/shared/constants'
import { queryOptions } from '@tanstack/react-query'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import {
  emailOTPClient,
  lastLoginMethodClient,
  organizationClient,
  twoFactorClient,
} from 'better-auth/client/plugins'
import { getSessionCookie } from 'better-auth/cookies'
import { createAuthClient } from 'better-auth/react'

const AUTH_BASE_PATH = '/auth'

const getAuthHeadersIsomorphic = createIsomorphicFn()
  .server(() => {
    const request = getRequest()

    return {
      cookie: request.headers.get('cookie') ?? '',
      'user-agent': request.headers.get('user-agent') ?? '',
    }
  })
  .client(() => ({}))

// WARN: Every SSR call leaves from one egress address and shares the api's per-IP get-session bucket, so a request without a session cookie must never reach it (security.md → Auth).
const hasNoSessionCookie = createIsomorphicFn()
  .server(
    () => !getSessionCookie(getRequest(), { cookiePrefix: AUTH_COOKIE_PREFIX })
  )
  .client(() => false)

const authFetch = (input: RequestInfo | URL, init?: RequestInit) =>
  hasNoSessionCookie() &&
  input instanceof URL &&
  input.pathname === `${AUTH_BASE_PATH}/get-session`
    ? Promise.resolve(Response.json(null))
    : fetch(input, init)

export const authClient = createAuthClient({
  basePath: AUTH_BASE_PATH,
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
