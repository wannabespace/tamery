import { randomBytes, timingSafeEqual } from 'node:crypto'

import { Effect } from 'effect'

export const newToken = () => randomBytes(32).toString('base64url')

const lent = new Set<string>()

/** WARN(security): Lent to one ACP session and revoked when it closes, so an agent never keeps a token that outlives its chat. */
export const lendToken = Effect.acquireRelease(
  Effect.sync(() => {
    const token = newToken()
    lent.add(token)
    return token
  }),
  (token) => Effect.sync(() => lent.delete(token))
)

export const isAuthorized = (header: string | undefined, saved: string) => {
  const received = Buffer.from(header ?? '')
  return [saved, ...lent].some((token) => {
    const expected = Buffer.from(`Bearer ${token}`)
    return (
      received.length === expected.length && timingSafeEqual(received, expected)
    )
  })
}
