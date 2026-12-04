import { expect, test } from 'bun:test'

import { Effect, Layer, Schema } from 'effect'
import { HttpRouter } from 'effect/http'
import {
  Rpc,
  RpcClient,
  RpcGroup,
  RpcSerialization,
  RpcServer,
} from 'effect/rpc'

import { jsonEncoded, Output, OutputValues } from './rpc'
import { rpcProtocol } from './rpc-client'

const sent = () => [
  new Date('2026-12-02T10:00:00.123Z'),
  12_345_678_901_234_567_890n,
  new Uint8Array([0, 1, 254, 255]),
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
  undefined,
  null,
  'text',
  1.5,
  true,
  new URL('https://tamery.app/a?b=c'),
  new Set([1n, 'two']),
  new Map<unknown, unknown>([['at', new Date(0)]]),
  { dropped: undefined, kept: [new Date(1), { deep: 2n }] },
  { $date: '2026-12-02T10:00:00.000Z' },
  { toJSON: () => 'hex' },
  -0,
  // oxlint-disable-next-line no-sparse-arrays -- a hole is the case under test
  [1, , 3],
]

const received = () => {
  const values: unknown[] = sent()
  values[14] = { kept: [new Date(1), { deep: 2n }] }
  values[16] = {}
  values[18] = [1, undefined, 3]
  return values
}

const overTheWire = (value: unknown): unknown =>
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- the JSON text is the wire, and a structured clone keeps what JSON loses
  JSON.parse(JSON.stringify(value))

const result = () => ({
  duration: 3,
  result: [
    {
      affectedRows: null,
      columns: ['at', 'big', 'bytes'],
      rows: [[new Date(5), 1n, new Uint8Array([7])]],
      truncated: false,
    },
  ],
})

test('query data round-trips through its JSON codec', () => {
  const codec = Schema.toCodecJson(Output<unknown[]>())
  const wire = overTheWire(Schema.encodeSync(codec)(sent()))
  expect(Schema.decodeUnknownSync(codec)(wire)).toStrictEqual(received())
  const [invalid] = Schema.decodeUnknownSync(codec)(
    overTheWire(Schema.encodeSync(codec)([new Date(Number.NaN)]))
  )
  expect(invalid instanceof Date && Number.isNaN(invalid.getTime())).toBe(true)
})

test('decoding leaves the parsed wire value as it was', () => {
  const codec = Schema.toCodecJson(Output<ReturnType<typeof result>>())
  const wire = overTheWire(Schema.encodeSync(codec)(result()))
  const copy = structuredClone(wire)
  expect(Schema.decodeUnknownSync(codec)(wire)).toStrictEqual(result())
  expect(Schema.decodeUnknownSync(codec)(wire)).toStrictEqual(result())
  expect(wire).toStrictEqual(copy)
})

test('values and rows round-trip exactly through an RPC server and client', async () => {
  const EchoRpcs = RpcGroup.make(
    Rpc.make('query.echo', {
      payload: { values: OutputValues },
      success: Output<{
        result: ReturnType<typeof result>
        values: unknown[]
      }>(),
    })
  )
  const handler = HttpRouter.toWebHandler(
    RpcServer.layerHttp({
      group: EchoRpcs,
      path: '/rpc/',
      protocol: 'http',
    }).pipe(
      Layer.provide([
        EchoRpcs.toLayer({
          'query.echo': ({ values }) =>
            Effect.succeed({ result: result(), values }),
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
    const echo = RpcClient.make(EchoRpcs).pipe(
      Effect.andThen((client) => client['query.echo']({ values: sent() })),
      Effect.provide(
        rpcProtocol({ url: `http://localhost:${server.port}/rpc` })
      ),
      Effect.scoped
    )
    expect(await Effect.runPromise(echo)).toStrictEqual({
      result: result(),
      values: received(),
    })
  } finally {
    await server.stop(true)
    await handler.dispose()
  }
})

test('a payload field that nests undefined reaches the server through the client', async () => {
  const ChatRpcs = RpcGroup.make(
    Rpc.make('chat.echo', {
      payload: { messages: jsonEncoded(Schema.Array(Schema.ObjectKeyword)) },
      success: Schema.Array(Schema.ObjectKeyword),
    })
  )
  const handler = HttpRouter.toWebHandler(
    RpcServer.layerHttp({
      group: ChatRpcs,
      path: '/rpc/',
      protocol: 'http',
    }).pipe(
      Layer.provide([
        ChatRpcs.toLayer({
          'chat.echo': ({ messages }) => Effect.succeed(messages),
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
    const echo = RpcClient.make(ChatRpcs).pipe(
      Effect.andThen((client) =>
        client['chat.echo']({
          messages: [
            {
              id: 'm1',
              metadata: undefined,
              parts: [
                {
                  providerMetadata: undefined,
                  states: [undefined],
                  text: 'hi',
                  type: 'text',
                },
              ],
            },
          ],
        })
      ),
      Effect.provide(
        rpcProtocol({ url: `http://localhost:${server.port}/rpc` })
      ),
      Effect.scoped
    )
    expect(await Effect.runPromise(echo)).toStrictEqual([
      { id: 'm1', parts: [{ states: [null], text: 'hi', type: 'text' }] },
    ])
  } finally {
    await server.stop(true)
    await handler.dispose()
  }
})
