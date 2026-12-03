import { ApiRpcs } from '@tamery/api/rpcs'
import { AUTH_COOKIE_PREFIX } from '@tamery/shared/constants'
import { RPC_PATH } from '@tamery/shared/ports'
import { makeRpcClient } from '@tamery/shared/rpc-client'
import { getRequest } from '@tanstack/react-start/server'
import { getSessionCookie } from 'better-auth/cookies'
import { z } from 'zod'

const cookie = () => getRequest().headers.get('cookie') ?? ''

export const api = makeRpcClient(ApiRpcs, {
  headers: () => ({ cookie: cookie() }),
  url: `${import.meta.env.VITE_PUBLIC_API_URL}${RPC_PATH}`,
})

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
