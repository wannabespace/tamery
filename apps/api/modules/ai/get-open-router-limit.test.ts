import { afterAll, expect, spyOn, test } from 'bun:test'

import { AiRpcs } from '@tamery/api-contract/ai'
import { AiAccess } from '@tamery/api-contract/context'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { Headers } from 'effect/http'
import { Rpc, RpcMessage } from 'effect/rpc'

import { permissions } from '~/rpc/permissions'

import { getOpenRouterLimitHandler } from './handlers/get-open-router-limit'

const id = '0190a000-0000-7000-8000-000000000001'
const runtime = ManagedRuntime.make(
  getOpenRouterLimitHandler.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        permissions.layer({ ai: { chat: { use: true } } } as never),
        Layer.succeed(AiAccess, {
          aiProviders: [{ id, key: 'key', kind: 'openrouter' }],
        } as never)
      )
    )
  )
)
const fetchSpy = spyOn(globalThis, 'fetch')
afterAll(() => fetchSpy.mockRestore())

test.each([
  [401, 'AiKeyRefused'],
  [403, 'AiKeyRefused'],
  [503, 'AiProviderUnreachable'],
])(
  'a key OpenRouter answers with %d fails as %s, so only an outage alerts',
  async (status, tag) => {
    fetchSpy.mockResolvedValueOnce(new Response(null, { status }))

    const failure = await runtime.runPromise(
      Effect.flatMap(AiRpcs.accessHandler('GetOpenRouterLimit'), (handler) =>
        Effect.flip(
          handler(
            { id },
            {
              client: new Rpc.ServerClient(0),
              headers: Headers.empty,
              remoteParentSpan: undefined,
              requestId: RpcMessage.RequestId(0),
            }
          )
        )
      )
    )

    expect(failure).toMatchObject({ _tag: tag })
  }
)
