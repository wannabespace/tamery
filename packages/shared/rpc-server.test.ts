import { expect, test } from 'bun:test'

import { Cause, Effect, Exit, Layer, Schema, Stream } from 'effect'
import { HttpRouter } from 'effect/http'
import type { RpcClientError } from 'effect/rpc'
import {
  Rpc,
  RpcClient,
  RpcGroup,
  RpcSerialization,
  RpcServer,
} from 'effect/rpc'

import { Output, RPC_MIN_VERSION, RpcDefect, UNEXPECTED_DEFECT } from './rpc'
import { rpcProtocol } from './rpc-client'
import { heartbeat, httpRequestHeaders, serveRpc } from './rpc-server'

const SECRET =
  'insert into users values ($1) -- params: postgres://u:hunter2@db'

const TestRpcs = RpcGroup.make(
  Rpc.make('ip', {
    defect: RpcDefect,
    success: Output<string | null>(),
  }),
  Rpc.make('crash', {
    defect: RpcDefect,
    success: Output<undefined>(),
  }),
  Rpc.make('typed', {
    defect: RpcDefect,
    payload: { count: Schema.Number },
    success: Output<number>(),
  })
)

const serve = async (
  run: (
    client: RpcClient.FromGroup<typeof TestRpcs, RpcClientError.RpcClientError>,
    url: string
  ) => Promise<void>
) => {
  const handler = HttpRouter.toWebHandler(
    RpcServer.layerHttp({
      disableFatalDefects: true,
      group: TestRpcs,
      path: '/rpc/',
      protocol: 'http',
    }).pipe(
      Layer.provide([
        TestRpcs.toLayer({
          crash: () => Effect.die(new Error(SECRET, { cause: SECRET })),
          ip: () =>
            httpRequestHeaders.pipe(
              Effect.map((headers) => headers.get('cf-connecting-ip'))
            ),
          typed: ({ count }) => Effect.succeed(count),
        }),
        RpcSerialization.layerNdjson,
      ])
    ),
    { disableLogger: true }
  )
  const server = Bun.serve({
    fetch: (request) => handler.handler(request),
    port: 0,
  })
  try {
    const url = `http://localhost:${server.port}/rpc`
    await Effect.runPromise(
      RpcClient.make(TestRpcs).pipe(
        Effect.andThen((client) => Effect.promise(() => run(client, url))),
        Effect.provide(
          rpcProtocol({
            headers: Effect.succeed({ 'cf-connecting-ip': '203.0.113.1' }),
            url,
          })
        ),
        Effect.scoped
      )
    )
  } finally {
    await server.stop(true)
    await handler.dispose()
  }
}

const defectOf = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) ? Cause.squash(exit.cause) : null

test('a handler reads the HTTP request, never headers the client put in the RPC envelope', async () => {
  await serve(async (client) => {
    const ip = await Effect.runPromise(
      client.ip(undefined, {
        headers: { 'cf-connecting-ip': '198.51.100.7' },
      } as never)
    )
    expect(ip).toBe('203.0.113.1')
  })
})

test('a defect reaches the client as a constant message, never its text or cause', async () => {
  await serve(async (client) => {
    const exit = await Effect.runPromiseExit(client.crash())
    expect(JSON.stringify(defectOf(exit))).not.toContain('hunter2')
    expect(defectOf(exit)).toBe(UNEXPECTED_DEFECT)
  })
})

test('a payload that fails to decode is answered with the constant defect', async () => {
  await serve(async (_client, url) => {
    const response = await fetch(`${url}/`, {
      body: `${JSON.stringify({
        _tag: 'Request',
        headers: [],
        id: '1',
        payload: { count: 'postgres://u:hunter2@db' },
        tag: 'typed',
      })}\n`,
      headers: { 'content-type': 'application/ndjson' },
      method: 'POST',
    })
    const body = await response.text()
    expect(body).not.toContain('hunter2')
    expect(body).toContain(UNEXPECTED_DEFECT)
  })
})

const QuietRpcs = RpcGroup.make(
  Rpc.make('quiet', {
    defect: RpcDefect,
    payload: { first: Schema.Boolean },
    stream: true,
    success: Schema.String,
  })
)

const quiet = ({ first }: { readonly first: boolean }) =>
  Stream.concat(
    first ? Stream.make('first') : Stream.empty,
    Stream.fromEffect(Effect.as(Effect.sleep('9 seconds'), 'done'))
  )

const serveQuiet = async (
  withHeartbeat: boolean,
  run: (url: string) => Promise<void>
) => {
  const rpcs = RpcServer.layerHttp({
    group: QuietRpcs,
    path: '/rpc/',
    protocol: 'http',
  })
  const handler = HttpRouter.toWebHandler(
    (withHeartbeat
      ? rpcs.pipe(Layer.provide(heartbeat('1 second')))
      : rpcs
    ).pipe(
      Layer.provide([
        QuietRpcs.toLayer({ quiet }),
        RpcSerialization.layerNdjson,
      ])
    ),
    { disableLogger: true }
  )
  const server = Bun.serve({
    fetch: (request) => handler.handler(request),
    // WARN(engine): Bun times out in 4 s steps and ignores writes below 5 s, so a shorter timeout proves nothing.
    idleTimeout: 5,
    port: 0,
  })
  try {
    await run(`http://localhost:${server.port}/rpc`)
  } finally {
    await server.stop(true)
    await handler.dispose()
  }
}

const collect = (url: string, first: boolean) =>
  Effect.runPromiseExit(
    RpcClient.make(QuietRpcs).pipe(
      Effect.andThen((client) => Stream.runCollect(client.quiet({ first }))),
      Effect.provide(rpcProtocol({ url })),
      Effect.scoped
    )
  )

test('Bun closes a streamed answer that stays quiet past its idle timeout', async () => {
  await serveQuiet(false, async (url) => {
    expect(Exit.isFailure(await collect(url, true))).toBe(true)
  })
}, 20_000)

test('heartbeats keep a quiet stream open past the idle timeout, before and after its first value', async () => {
  await serveQuiet(true, async (url) => {
    const [before, after] = await Promise.all([
      collect(url, false),
      collect(url, true),
    ])
    expect(Exit.isSuccess(before) && [...before.value]).toEqual(['done'])
    expect(Exit.isSuccess(after) && [...after.value]).toEqual(['first', 'done'])
  })
}, 20_000)

test('an answer starts before its first value, so a proxy waiting on headers never times out', async () => {
  await serveQuiet(true, async (url) => {
    const started = Date.now()
    const response = await fetch(`${url}/`, {
      body: `${JSON.stringify({ _tag: 'Request', headers: [], id: '1', payload: { first: false }, tag: 'quiet' })}\n`,
      headers: { 'content-type': 'application/x-ndjson' },
      method: 'POST',
    })
    expect(Date.now() - started).toBeLessThan(1000)
    await response.body?.cancel()
  })
})

const route = async (headers: Record<string, string>) => {
  const answer = await serveRpc(
    new Request('https://server.test/rpc/', { headers, method: 'POST' }),
    {
      effect: () => Promise.resolve(new Response('effect')),
      legacy: () => new Response('legacy'),
    }
  )
  return answer.text()
}

// WARN(deprecated): Tests the 0.x legacy branch of `serveRpc`; remove after 2027-01.
test('a request without a 1.x version reaches legacy oRPC on the same path', async () => {
  const headerSets: Record<string, string>[] = [
    {},
    { 'x-app-version': '0.99.6' },
    { 'x-desktop': 'true', 'x-desktop-version': '0.99.6' },
    { 'x-app-version': 'garbage' },
  ]
  for (const headers of headerSets) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one request per header set
    expect(await route(headers)).toBe('legacy')
  }
})

test('a 1.x version reaches Effect RPC on the same path', async () => {
  for (const version of [RPC_MIN_VERSION, '1.0.0-beta.3', '2.3.4']) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one request per version
    expect(await route({ 'x-app-version': version })).toBe('effect')
  }
})
