import { expect, test } from 'bun:test'

import { Context, Effect, Layer } from 'effect'
import { HttpClient, HttpClientRequest, HttpRouter } from 'effect/http'
import { Rpc, RpcGroup, RpcSerialization, RpcServer } from 'effect/rpc'

import { Output, RPC_MIN_VERSION, VERSION_HEADER } from './rpc'
import { makeRpcClient } from './rpc-client'

const CallHeaders = Context.Reference<Record<string, string>>('CallHeaders', {
  defaultValue: () => ({}),
})

const PingRpcs = RpcGroup.make(
  Rpc.make('ping', { success: Output<undefined>() })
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
    const client = makeRpcClient(PingRpcs, {
      headers: () => ({ authorization: 'Bearer transport' }),
      transformClient: (client) =>
        HttpClient.mapRequestEffect(client, (request) =>
          Effect.map(Effect.service(CallHeaders), (headers) =>
            HttpClientRequest.setHeaders(request, headers)
          )
        ),
      url,
    })
    await Effect.runPromise(
      client
        .ping()
        .pipe(Effect.provideService(CallHeaders, { cookie: 'session=1' }))
    )
    const [headers] = seen
    expect(headers?.get('authorization')).toBe('Bearer transport')
    expect(headers?.get('cookie')).toBe('session=1')
    expect(headers?.get(VERSION_HEADER)).toBe(RPC_MIN_VERSION)
    expect(headers?.has('b3')).toBe(false)
    expect(headers?.has('traceparent')).toBe(false)
    await Effect.runPromise(
      makeRpcClient(PingRpcs, { url, version: '1.4.2' }).ping()
    )
    expect(seen[1]?.get(VERSION_HEADER)).toBe('1.4.2')
  })
})

test('a void result reaches the client', async () => {
  await serve(async (url) => {
    const client = makeRpcClient(PingRpcs, { url })
    expect(await Effect.runPromise(client.ping())).toBeUndefined()
  })
})

test('an update-required answer tells the client to update', async () => {
  await serve(async (url) => {
    let told = 0
    const client = makeRpcClient(PingRpcs, {
      onUpdateRequired: () => {
        told += 1
      },
      url,
    })
    await expect(Effect.runPromise(client.ping())).rejects.toBeDefined()
    expect(told).toBe(1)
  }, 426)
})
