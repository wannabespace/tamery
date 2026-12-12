import { expect, test } from 'bun:test'

import { Effect, Exit, Scope } from 'effect'

import { getDecideWrite, isAuthorized, lendToken } from './mcp-token'

const bearer = (token: string) => `Bearer ${token}`

test('a lent token opens the server only until its session closes', async () => {
  const scope = Effect.runSync(Scope.make())
  const token = await Effect.runPromise(Scope.provide(lendToken(null), scope))

  expect(isAuthorized(bearer(token), 'saved')).toBe(true)
  await Effect.runPromise(Scope.close(scope, Exit.void))
  expect(isAuthorized(bearer(token), 'saved')).toBe(false)
})

test('the saved token still opens the server and nothing else does', () => {
  expect(isAuthorized(bearer('saved'), 'saved')).toBe(true)
  expect(isAuthorized(bearer('other'), 'saved')).toBe(false)
  expect(isAuthorized(undefined, 'saved')).toBe(false)
})

const decideWrite = () => Effect.succeed(false)

test('a token lent to a session for another device carries main’s box for writes, and no other token does', async () => {
  const scope = Effect.runSync(Scope.make())
  const remote = await Effect.runPromise(
    Scope.provide(lendToken(decideWrite), scope)
  )
  const local = await Effect.runPromise(Scope.provide(lendToken(null), scope))

  expect(getDecideWrite(bearer(remote))).toBe(decideWrite)
  expect(getDecideWrite(bearer(local))).toBeNull()
  expect(getDecideWrite(bearer('saved'))).toBeNull()
  await Effect.runPromise(Scope.close(scope, Exit.void))
  expect(getDecideWrite(bearer(remote))).toBeNull()
})
