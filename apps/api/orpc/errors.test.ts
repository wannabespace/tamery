import '@orpc/effect/extensions/effect'
import { expect, test } from 'bun:test'

import { createORPCClient, ORPCError, ResponseError } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import { os } from '@orpc/server'
import type { RouterClient } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { declaredErrors } from '@tamery/shared/orpc-error'
import { Effect } from 'effect'

import { ERROR_STATUS } from './errors'

// WARN: Built with no arguments, so an error whose message takes one falls back to its code's default.
const router = Object.fromEntries(
  declaredErrors.map((declared) => [
    declared.name,
    os.errors({ [declared.code]: declared }).effect(function* fail() {
      return yield* Effect.fail(Reflect.construct(declared, []))
    }),
  ])
)

const handler = new RPCHandler(router, { errorStatusMap: ERROR_STATUS })

const client: RouterClient<typeof router> = createORPCClient(
  new RPCLink({
    fetch: async (url, init) => {
      const { response } = await handler.handle(new Request(url, init))
      return response ?? new Response(null, { status: 404 })
    },
    origin: 'http://api.test',
  })
)

for (const declared of declaredErrors) {
  test(`${declared.name} answers its declared status and arrives as itself`, async () => {
    expect(ERROR_STATUS[declared.code]).toBe(declared.status)

    const received = await client[declared.name]?.().catch((error) => error)

    expect(received).toBeInstanceOf(ORPCError)
    expect(received).toBeInstanceOf(declared)
    expect(received).toMatchObject({
      code: declared.code,
      defined: true,
      message: Reflect.construct(declared, []).message,
    })
    expect(received.cause).toBeInstanceOf(ResponseError)
    expect(received.cause.response.status).toBe(declared.status)
  })
}
