import { expect, test } from 'bun:test'

import { Context, Effect, Layer, ManagedRuntime, Schema } from 'effect'
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpRouter,
} from 'effect/http'
import {
  Rpc,
  RpcClient,
  RpcGroup,
  RpcSerialization,
  RpcServer,
} from 'effect/rpc'

import type { RpcProtocolOptions } from './client'
import { rpcProtocol } from './client'
import { Output, RPC_MIN_VERSION, VERSION_HEADER } from './index'

const CallHeaders = Context.Reference<Record<string, string>>('CallHeaders', {
  defaultValue: () => ({}),
})

const PingRpcs = RpcGroup.make(
  Rpc.make('ping', { success: Output<undefined>() })
)

const ping = (options: RpcProtocolOptions) =>
  RpcClient.make(PingRpcs).pipe(
    Effect.andThen((client) => client.ping()),
    Effect.provide(rpcProtocol(options)),
    Effect.scoped
  )

const serve = async (
  run: (url: string, seen: Headers[]) => Promise<void>,
  status = 200
) => {
  const seen: Headers[] = []
  const handler = HttpRouter.toWebHandler(
    RpcServer.layerHttp({
      group: PingRpcs,
      path: '/rpc/',
      protocol: 'http',
    }).pipe(
      Layer.provide([
        PingRpcs.toLayer({ ping: () => Effect.succeed(undefined) }),
        RpcSerialization.layerNdjson,
      ])
    ),
    { disableLogger: true }
  )
  const server = Bun.serve({
    fetch: (request) => {
      seen.push(request.headers)
      return status === 200
        ? handler.handler(request)
        : new Response('outdated', { status })
    },
    port: 0,
  })
  try {
    await run(`http://localhost:${server.port}/rpc`, seen)
  } finally {
    await server.stop(true)
    await handler.dispose()
  }
}

test('a call sends its own headers over HTTP with its version, never trace headers', async () => {
  await serve(async (url, seen) => {
    await Effect.runPromise(
      ping({
        headers: Effect.succeed({ authorization: 'Bearer transport' }),
        transformClient: (http) =>
          HttpClient.mapRequestEffect(http, (request) =>
            Effect.map(Effect.service(CallHeaders), (headers) =>
              HttpClientRequest.setHeaders(request, headers)
            )
          ),
        url,
      }).pipe(Effect.provideService(CallHeaders, { cookie: 'session=1' }))
    )
    const [headers] = seen
    expect(headers?.get('authorization')).toBe('Bearer transport')
    expect(headers?.get('cookie')).toBe('session=1')
    expect(headers?.get(VERSION_HEADER)).toBe(RPC_MIN_VERSION)
    expect(headers?.has('b3')).toBe(false)
    expect(headers?.has('traceparent')).toBe(false)
    await Effect.runPromise(ping({ url, version: '1.4.2' }))
    expect(seen[1]?.get(VERSION_HEADER)).toBe('1.4.2')
  })
})

test('a void result reaches the client', async () => {
  await serve(async (url) => {
    expect(await Effect.runPromise(ping({ url }))).toBeUndefined()
  })
})

test('an update-required answer tells the client to update', async () => {
  await serve(async (url) => {
    let told = 0
    await expect(
      Effect.runPromise(
        ping({
          onUpdateRequired: () => {
            told += 1
          },
          url,
        })
      )
    ).rejects.toBeDefined()
    expect(told).toBe(1)
  }, 426)
})

test('an answer this build cannot decode tells the client to update', async () => {
  const NewerRpcs = RpcGroup.make(
    Rpc.make('ping', { success: Schema.Literal('pong') })
  )
  await serve(async (url) => {
    let told = 0
    await expect(
      Effect.runPromise(
        RpcClient.make(NewerRpcs).pipe(
          Effect.andThen((client) => client.ping()),
          Effect.provide(
            rpcProtocol({
              onUpdateRequired: () => {
                told += 1
              },
              url,
            })
          ),
          Effect.scoped
        )
      )
    ).rejects.toBeDefined()
    expect(told).toBe(1)
  })
})

test('protocols in one runtime keep their own request init', async () => {
  await serve(async (url) => {
    const seen: (RequestRedirect | undefined)[] = []
    const fetch = Object.assign(
      (input: RequestInfo | URL, init?: RequestInit) => {
        seen.push(init?.redirect)
        return globalThis.fetch(input, init)
      },
      { preconnect: globalThis.fetch.preconnect }
    )
    const Pinger = Context.Service<Effect.Effect<undefined, unknown>>('Pinger')
    const runtime = ManagedRuntime.make(
      Layer.effect(
        Pinger,
        RpcClient.make(PingRpcs).pipe(Effect.map((client) => client.ping()))
      ).pipe(
        Layer.provide(rpcProtocol({ requestInit: { redirect: 'error' }, url }))
      )
    )
    await runtime.runPromise(
      Effect.all([
        Effect.flatten(Pinger),
        ping({ requestInit: { redirect: 'manual' }, url }),
      ]).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch))
    )
    await runtime.dispose()
    expect(seen).toEqual(['error', 'manual'])
  })
})
