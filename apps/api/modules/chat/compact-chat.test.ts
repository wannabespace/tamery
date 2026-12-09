import { expect, mock, test } from 'bun:test'

import { ProviderFailure } from '@tamery/ai/errors'
import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession, Payer } from '@tamery/api-contract/context'
import { Effect, Layer, ManagedRuntime, Option, Redacted } from 'effect'
import { Headers } from 'effect/http'
import { Rpc, RpcMessage } from 'effect/rpc'

import { AiProviders } from '~/modules/billing'
import { McpServers } from '~/modules/mcp-servers'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { chatHandlers } from './handlers'
import { ChatPersist } from './persist'
import { ChatSession } from './session'
import { ChatTurn } from './turn'

const previous = { summary: 'earlier', throughMessageId: 'old' }
const compactChat = mock()
const runtime = ManagedRuntime.make(
  chatHandlers.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(AiProviders, {} as never),
        Layer.succeed(Attachments, {
          forModel: (history: unknown) => Effect.succeed(history),
        } as never),
        Layer.succeed(BackgroundWork, {} as never),
        Layer.succeed(ChatCompaction, {
          compact: compactChat,
          get: () => Effect.succeed(previous),
        } as never),
        Layer.succeed(ChatPersist, {
          loadMessages: () => Effect.succeed([{ id: 'message' }]),
        } as never),
        Layer.succeed(ChatSession, {} as never),
        Layer.succeed(ChatStream, {} as never),
        Layer.succeed(ChatTurn, {} as never),
        Layer.succeed(Db, {} as never),
        Layer.succeed(McpServers, {} as never),
        Layer.succeed(Publisher, (() => ({})) as never)
      )
    )
  )
)

const run = () =>
  runtime.runPromise(
    Effect.flatMap(ChatRpcs.accessHandler('CompactChat'), (handler) =>
      handler(
        { chatId: '0190a000-0000-7000-8000-000000000001' },
        {
          client: new Rpc.ServerClient(0),
          headers: Headers.empty,
          remoteParentSpan: undefined,
          requestId: RpcMessage.RequestId(0),
        }
      )
    ).pipe(
      Effect.provideService(Payer, {
        answer: (
          _scope: unknown,
          attempt: (provider: unknown, telemetry: unknown) => unknown
        ) =>
          (attempt({ key: 'key' }, {}) as Effect.Effect<unknown>).pipe(
            Effect.map(Option.some)
          ),
      } as never),
      Effect.provideService(CurrentSession, { user: { id: 'member' } } as never)
    )
  )

test('answers true when it wrote a new summary', async () => {
  compactChat.mockReturnValue(
    Effect.succeed({ summary: 'new', throughMessageId: 'message' })
  )
  expect(await run()).toBe(true)
})

test('answers false when nothing precedes the last question', async () => {
  compactChat.mockReturnValue(Effect.succeed(previous))
  expect(await run()).toBe(false)
})

test('a provider failure is an error, never a quiet success', async () => {
  compactChat.mockReturnValue(
    Effect.fail(
      new ProviderFailure({ cause: Redacted.make(null), type: 'server' })
    )
  )
  await expect(run()).rejects.toMatchObject({
    message: 'Compacting failed. Try again.',
  })
})
