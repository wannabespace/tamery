import { expect, mock, test } from 'bun:test'

import { ChatStream } from '@tamery/ai/features'
import { Context, Effect, Layer, ManagedRuntime, Stream } from 'effect'

import type { AiProviders as AiProvidersTag } from '~/modules/billing'
import { Db } from '~/platform/db'
import { AiAccess, CurrentSession } from '~/rpc/context'

import { ChatSession } from '../../session'
import type { ChatTurn as ChatTurnTag } from '../../turn'

const AiProviders = Context.Service<never, never>()(
  'billing/AiProviders'
) as unknown as typeof AiProvidersTag
const ChatTurn = Context.Service<never, never>()(
  'chat/ChatTurn'
) as unknown as typeof ChatTurnTag
mock.module('~/modules/billing', () => ({ AiProviders }))
mock.module('../../turn', () => ({ ChatTurn }))

let last: unknown = null
let payer: unknown = {}
const payFor = mock(() => Effect.sync(() => payer))
const start = mock(() => Effect.succeed(null))
const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    Layer.succeed(Db, {
      query: {
        chatsMessages: { findFirst: () => Effect.sync(() => last) },
      },
      transaction: (run: () => unknown) => run(),
    } as never),
    Layer.succeed(ChatStream, {
      resume: () => Effect.succeed(null),
    } as never),
    Layer.succeed(AiProviders, { payFor } as never),
    Layer.succeed(ChatSession, {
      ensureChat: () => Effect.succeed({ compactAt: null }),
      owned: () => Effect.succeed({ connectionResourceId: 'resource' }),
    } as never),
    Layer.succeed(ChatTurn, { start } as never)
  )
)

const { attachStream } = await import('./attach-stream')

const attach = (providerId?: string) => {
  payFor.mockClear()
  start.mockClear()
  return runtime.runPromise(
    Stream.runCollect(
      attachStream({
        chatId: '0190a000-0000-7000-8000-000000000001',
        ...(providerId && { providerId }),
      }).pipe(
        Stream.provideService(AiAccess, {
          aiProviders: null,
          subscription: null,
        } as never),
        Stream.provideService(CurrentSession, {
          user: { id: 'member' },
        } as never)
      )
    )
  )
}

test('a question a coding agent took never restarts on the server', async () => {
  last = {
    metadata: { provider: { id: 'agent', kind: 'agent', name: 'Codex' } },
    role: 'user',
  }

  expect(await attach()).toEqual([])
  expect(payFor).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
})

test('a question no agent took restarts on the server', async () => {
  last = { metadata: null, role: 'user' }

  await attach()
  expect(start).toHaveBeenCalledTimes(1)
})

test('a pinned chat restarts only through its provider', async () => {
  last = { metadata: null, role: 'user' }
  const pinnedId = '0190a000-0000-7000-8000-000000000003'

  await attach(pinnedId)
  expect(payFor).toHaveBeenCalledWith(expect.anything(), pinnedId)
})

test('an unanswered question nobody can pay for fails like a sent one', async () => {
  last = { metadata: null, role: 'user' }
  payer = null

  await expect(attach()).rejects.toMatchObject({ _tag: 'AiBudgetSpent' })
  expect(start).not.toHaveBeenCalled()
  payer = {}
})

test('an answered chat restarts nothing and asks nobody to pay', async () => {
  last = { metadata: null, role: 'assistant' }

  expect(await attach()).toEqual([])
  expect(payFor).not.toHaveBeenCalled()
})
