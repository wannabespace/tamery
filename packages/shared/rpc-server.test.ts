import { expect, test } from 'bun:test'

import { Cause, Effect, Exit, Layer, Schema } from 'effect'
import { HttpRouter } from 'effect/http'
import { Rpc, RpcGroup, RpcSerialization, RpcServer } from 'effect/rpc'

import { Output } from './rpc'
import { makeRpcClient } from './rpc-client'
import {
  httpRequestHeaders,
  redactedNdjson,
  UNEXPECTED_DEFECT,
} from './rpc-server'

const SECRET =
  'insert into users values ($1) -- params: postgres://u:hunter2@db'

const TestRpcs = RpcGroup.make(
  Rpc.make('ip', { success: Output<string | null>() }),
  Rpc.make('crash', { success: Output<undefined>() }),
  Rpc.make('typed', {
    payload: { count: Schema.Number },
    success: Output<number>(),
  })
)

const serve = async (
  run: (
    client: ReturnType<typeof makeRpcClient<RpcGroup.Rpcs<typeof TestRpcs>>>,
    url: string
  ) => Promise<void>
) => {
  const reported: [string | null, unknown][] = []
  const handler = HttpRouter.toWebHandler(
    RpcServer.layerHttp({
      disableFatalDefects: true,
      group: TestRpcs,
      path: '/rpc',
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
        Layer.succeed(
          RpcSerialization.RpcSerialization,
          redactedNdjson(({ defect, tag }) => reported.push([tag, defect]))
        ),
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
    await run(
      makeRpcClient(TestRpcs, {
        headers: () => ({ 'cf-connecting-ip': '203.0.113.1' }),
        url,
      }),
      url
    )
  } finally {
    await server.stop(true)
    await handler.dispose()
  }
  return reported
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
  const reported = await serve(async (client) => {
    const exit = await Effect.runPromiseExit(client.crash())
    expect(JSON.stringify(defectOf(exit))).not.toContain('hunter2')
    expect(defectOf(exit)).toBe(UNEXPECTED_DEFECT)
  })
  expect(reported.map(([tag]) => tag)).toEqual(['crash'])
})

test('a payload that fails to decode is reported and redacted', async () => {
  const reported = await serve(async (_client, url) => {
    const response = await fetch(url, {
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
  expect(reported).toHaveLength(1)
  expect(reported[0]?.[0]).toBe('typed')
})
