import { randomBytes, timingSafeEqual } from 'node:crypto'

import { Effect } from 'effect'

export const newToken = () => randomBytes(32).toString('base64url')

/** WARN(security): A write on "ask" from a turn another device started: decided here in main, never by a Tamery window. */
export type DecideWrite = (
  write: { connection: string; statement: string },
  signal: AbortSignal
) => Effect.Effect<boolean>

const lent = new Map<string, DecideWrite | null>()

/** WARN(security): Lent to one ACP session and revoked when it closes, so an agent never keeps a token that outlives its chat. */
export const lendToken = (decideWrite: DecideWrite | null) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const token = newToken()
      lent.set(token, decideWrite)
      return token
    }),
    (token) => Effect.sync(() => lent.delete(token))
  )

const isToken = (header: string | undefined, token: string) => {
  const received = Buffer.from(header ?? '')
  const expected = Buffer.from(`Bearer ${token}`)
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  )
}

export const isAuthorized = (header: string | undefined, saved: string) =>
  [saved, ...lent.keys()].some((token) => isToken(header, token))

export const getDecideWrite = (header: string | undefined) =>
  [...lent].find(([token]) => isToken(header, token))?.[1] ?? null
