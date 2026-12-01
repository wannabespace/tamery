import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { ORPCRouter } from '@tamery/api/orpc/routers'
import { AUTH_COOKIE_PREFIX } from '@tamery/shared/constants'
import { getRequest } from '@tanstack/react-start/server'
import { getSessionCookie } from 'better-auth/cookies'
import { z } from 'zod'

const cookie = () => getRequest().headers.get('cookie') ?? ''

export const api: ORPCRouter = createORPCClient(
  new RPCLink({
    headers: () => ({ cookie: cookie() }),
    origin: import.meta.env.VITE_PUBLIC_API_URL,
    url: '/rpc',
  })
)

const sessionResponse = z
  .object({ user: z.object({ email: z.string() }) })
  .nullable()

export const getSessionUser = async () => {
  // WARN(security): A request without a session cookie must never reach get-session (security.md → Auth).
  if (!getSessionCookie(getRequest(), { cookiePrefix: AUTH_COOKIE_PREFIX })) {
    return null
  }

  const answer = await fetch(
    `${import.meta.env.VITE_PUBLIC_API_URL}/auth/get-session`,
    { headers: { cookie: cookie() } }
  ).catch(() => null)
  const session = sessionResponse.safeParse(
    answer?.ok ? await answer.json().catch(() => null) : null
  )
  if (!session.success || !session.data) {
    return null
  }
  return { email: session.data.user.email }
}
