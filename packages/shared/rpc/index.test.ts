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

import { rpcProtocol } from './client'
import { jsonEncoded, Output, OutputValues } from './index'

const row = () => [new Date(5), 1n, new Uint8Array([7]), Number.NaN, undefined]

test('rows keep what JSON loses through an RPC server and client', async () => {
  const EchoRpcs = RpcGroup.make(
    Rpc.make('query.echo', {
      payload: { values: OutputValues },
      success: Output<unknown[]>(),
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
          'query.echo': ({ values }) => Effect.succeed(values),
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
      Effect.andThen((client) => client['query.echo']({ values: row() })),
      Effect.provide(
        rpcProtocol({ url: `http://localhost:${server.port}/rpc` })
      ),
      Effect.scoped
    )
    expect(await Effect.runPromise(echo)).toStrictEqual(row())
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
