import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { ORPCRouter } from '@tamery/api/orpc/routers'
import { getRequest } from '@tanstack/react-start/server'
import { Result } from 'better-result'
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
  const response = await Result.tryPromise(async () => {
    const answer = await fetch(
      `${import.meta.env.VITE_PUBLIC_API_URL}/auth/get-session`,
      { headers: { cookie: cookie() } }
    )
    return answer.ok ? answer.json() : null
  })
  const session = sessionResponse.safeParse(response.unwrapOr(null))
  if (!session.success || !session.data) {
    return null
  }
  return { email: session.data.user.email }
}
