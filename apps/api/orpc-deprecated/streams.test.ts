import { afterAll, expect, mock, test } from 'bun:test'

import { createORPCClient, ORPCError } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { ModelUnavailable } from '@tamery/shared/errors/chat'
import { Deferred, Effect, Layer, ManagedRuntime, Stream } from 'effect'
import { Hono } from 'hono'

import { SessionActivity } from '~/auth/session-activity'
import { AiProviders, Subscriptions } from '~/modules/billing'
import type { ORPCRouter } from '~/orpc-deprecated/routers'
import { ApiConfig } from '~/platform/config'
import type { AppVariables } from '~/variables'

mock.module('~/auth/auth', () => ({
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

const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    Layer.succeed(ApiConfig, { MIN_DESKTOP_VERSION: 0 } as never),
    Layer.succeed(SessionActivity, {
      touch: () => Promise.resolve(),
    } as never),
    Layer.succeed(Subscriptions, {
      get: () => Effect.succeed({ id: 'sub-1', plan: 'pro', status: 'active' }),
    } as never),
    Layer.succeed(AiProviders, {
      enabled: () => Effect.succeed([{ kind: 'tamery' }]),
      payFor: () => Effect.succeed({ payer: 'tamery' }),
    } as never)
  )
)
const services = await runtime.context()
mock.module('~/runtime', () => ({ runtime, services }))

const endings: Record<
  string,
  Stream.Stream<{ type: 'finish' }, ModelUnavailable>
> = {
  broken: Stream.die(new Error('secret')),
  missing: Stream.fail(new ModelUnavailable()),
}

let left = Deferred.makeUnsafe<boolean>()

mock.module('~/rpc/handlers', () => ({
  handlersLayer: Layer.mergeAll(
    ChatRpcs.toLayerHandler('ChatEvents', () =>
      Stream.concat(
        Stream.make({ key: 'chat-1', type: 'delete' as const }),
        Stream.never
      ).pipe(Stream.ensuring(Deferred.succeed(left, true)))
    ),
    ChatRpcs.toLayerHandler('StreamChat', ({ model }) =>
      Stream.concat(
        Stream.make({ type: 'start' as const }),
        endings[model ?? ''] ?? Stream.make({ type: 'finish' as const })
      )
    ),
    MachinesRpcs.toLayerHandler('ListenSignInChallenge', () =>
      Stream.make({ ready: true })
    )
  ),
}))

const { handleLegacyRpc } = await import('~/orpc-deprecated/handler')

const server = Bun.serve({
  fetch: new Hono<{ Variables: AppVariables }>().all('/rpc/*', (c) =>
    handleLegacyRpc(c)
  ).fetch,
  port: 0,
})
afterAll(() => server.stop(true))

const client: ORPCRouter = createORPCClient(
  new RPCLink({ origin: server.url.origin, url: '/rpc' })
)

const read = async (events: AsyncIterable<unknown>) => {
  const items: unknown[] = []
  try {
    for await (const item of events) {
      items.push(item)
    }
  } catch (error) {
    return { error, items }
  }
  return { error: null, items }
}

const chat = (model?: string) => {
  const id = '0190a5f2-8c3e-7a1b-9c2d-3e4f5a6b7c8d'
  return client.ai.stream({
    chatId: id,
    connectionResourceId: id,
    messages: [],
    model,
  })
}

test('an old client reads a chat answer as events', async () => {
  expect(await read(await chat())).toEqual({
    error: null,
    items: [{ type: 'start' }, { type: 'finish' }],
  })
})

test('an old client reads a failing chat answer with its legacy code', async () => {
  const { error, items } = await read(await chat('missing'))
  expect(items).toEqual([{ type: 'start' }])
  expect(error).toBeInstanceOf(ORPCError)
  expect(error).toMatchObject({
    code: 'MODEL_UNAVAILABLE',
    message: new ModelUnavailable().message,
  })
})

test('an old client never reads a defect in a chat answer', async () => {
  const { error, items } = await read(await chat('broken'))
  expect(items).toEqual([{ type: 'start' }])
  expect(error).toBeInstanceOf(ORPCError)
  expect(error).toMatchObject({ code: 'INTERNAL_SERVER_ERROR' })
  expect(String((error as Error).message)).not.toContain('secret')
})

test('an old client reads a sign-in challenge as events', async () => {
  expect(
    await read(await client.account.challenge.listen({ codeChallenge: 'c' }))
  ).toEqual({ error: null, items: [{ ready: true }] })
})

test('an old client reads a sync feed as events, and leaving stops it', async () => {
  left = Deferred.makeUnsafe<boolean>()
  const events = await client.chats.events()
  expect(await events.next()).toEqual({
    done: false,
    value: { key: 'chat-1', type: 'delete' },
  })
  await events.return?.()
  await Effect.runPromise(Deferred.await(left))
})

test('a dropped connection stops a sync feed', async () => {
  left = Deferred.makeUnsafe<boolean>()
  const controller = new AbortController()
  const events = await client.chats.events(undefined, {
    signal: controller.signal,
  })
  await events.next()
  controller.abort()
  await Effect.runPromise(Deferred.await(left))
})
