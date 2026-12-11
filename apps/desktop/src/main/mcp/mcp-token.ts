import { randomBytes, timingSafeEqual } from 'node:crypto'

import type { RequestPermissionRequest } from '@agentclientprotocol/sdk'
import { Effect } from 'effect'

export const newToken = () => randomBytes(32).toString('base64url')

/** WARN(contract): Null while the session's turn runs in a window here, which asks the user itself. */
export type AskAway = (
  toolCall: RequestPermissionRequest['toolCall'],
  signal: AbortSignal
) => Effect.Effect<boolean | null>

const lent = new Map<string, AskAway>()

/** WARN(security): Lent to one ACP session and revoked when it closes, so an agent never keeps a token that outlives its chat. */
export const lendToken = (askAway: AskAway) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const token = newToken()
      lent.set(token, askAway)
      return token
    }),
    (token) => Effect.sync(() => lent.delete(token))
  )

export const getAskAway = (header: string | undefined) =>
  lent.get(header?.replace(/^Bearer /u, '') ?? '') ?? null

export const isAuthorized = (header: string | undefined, saved: string) => {
  const received = Buffer.from(header ?? '')
  return [saved, ...lent.keys()].some((token) => {
    const expected = Buffer.from(`Bearer ${token}`)
    return (
      received.length === expected.length && timingSafeEqual(received, expected)
    )
  })
}
