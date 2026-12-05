import { expect, mock, test } from 'bun:test'

import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { Cause } from 'effect'
import { Context, Deferred, Effect, Queue, Stream } from 'effect'
import { Hono } from 'hono'

import { SessionActivity } from '~/lib/session-activity'
import { AiProviders, Subscriptions } from '~/modules/billing'
import type { ORPCRouter } from '~/orpc/routers'
import { RequestInfo } from '~/rpc/context'
import { ApiRpcs } from '~/rpcs'
import type { AppVariables } from '~/variables'

mock.module('~/lib/auth', () => ({
  auth: {
    api: {
      getSession: () =>
        Promise.resolve({
          session: { id: 'session-1', userId: 'user-1' },
          user: { email: 'user@tamery.test', id: 'user-1', name: 'User' },
        }),
    },
  },
}))

mock.module('~/runtime', () => ({
  runtime: { runSync: Effect.runSync },
  services: Context.empty(),
}))

const left = Deferred.makeUnsafe<boolean>()

const handlers = await Effect.runPromise(
  ApiRpcs.toHandlers({
    ChatEvents: () =>
      Stream.concat(Stream.make({ id: 'event-1' }), Stream.never).pipe(
        Stream.ensuring(Deferred.succeed(left, true))
      ),
    ListenSignInChallenge: () =>
      Effect.gen(function* listen() {
        const queue = yield* Queue.make<{ token: string }, Cause.Done>()
        yield* Queue.offer(queue, { token: 'token-1' })
        yield* Queue.end(queue)
        return queue
      }),
    StreamChat: () => Stream.make({ type: 'start' }, { type: 'finish' }),
  } as never)
)

const services = Context.mergeAll(
  handlers,
  Context.make(SessionActivity, { touch: () => null } as never),
  Context.make(Subscriptions, {
    get: () => Effect.succeed({ id: 'sub-1', plan: 'pro', status: 'active' }),
  } as never),
  Context.make(AiProviders, {
    enabled: () => Effect.succeed([{ kind: 'tamery' }]),
    payFor: () => Effect.succeed({ payer: 'tamery' }),
  } as never)
)

mock.module('~/orpc/context', () => ({
  createContext: (c: { req: { raw: Request } }) => {
    const info = {
      clientIp: null,
      headers: c.req.raw.headers,
      isAppOutdated: false,
      isDesktop: false,
      log: () => null,
      userAgent: null,
    }
    return {
      ...info,
      addLogData: info.log,
      'effect/context': Context.add(services, RequestInfo, info),
      request: c.req.raw,
    }
  },
}))

const { handleLegacyRpc } = await import('~/orpc/handler')

const app = new Hono<{ Variables: AppVariables }>().all('/rpc/*', (c) =>
  handleLegacyRpc(c)
)

const client: ORPCRouter = createORPCClient(
  new RPCLink({
    fetch: (url, init) => Promise.resolve(app.fetch(new Request(url, init))),
    origin: 'http://api.test',
    url: '/rpc',
  })
)

const read = async (events: AsyncIterable<unknown>) => {
  const items: unknown[] = []
  for await (const item of events) {
    items.push(item)
  }
  return items
}

test('an old client reads a chat answer as events', async () => {
  const id = '0190a5f2-8c3e-7a1b-9c2d-3e4f5a6b7c8d'
  expect(
    await read(
      await client.ai.stream({
        chatId: id,
        connectionResourceId: id,
        messages: [],
      })
    )
  ).toEqual([{ type: 'start' }, { type: 'finish' }])
})

test('an old client reads a sign-in challenge as events', async () => {
  expect(
    await read(await client.account.challenge.listen({ codeChallenge: 'c' }))
  ).toEqual([{ token: 'token-1' }])
})

test('an old client reads a sync feed as events, and leaving stops it', async () => {
  const events = await client.chats.events()
  const first: unknown = await events.next()
  expect(first).toEqual({ done: false, value: { id: 'event-1' } })
  await events.return?.()
  await Effect.runPromise(Deferred.await(left))
})
