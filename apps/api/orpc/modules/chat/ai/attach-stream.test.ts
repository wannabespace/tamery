import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { ChatStream } from '@tamery/ai/features'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { AiProviders } from '~/modules/billing'
import { ChatSession } from '~/modules/chat/session'
import { ChatTurn } from '~/modules/chat/turn'
import { permissions } from '~/orpc/permissions'
import { Db } from '~/platform/db'

const passThrough = os.middleware(({ next }) => next())
mock.module('~/orpc', () => ({
  aiPermissionsMiddleware: passThrough,
  orpc: os.$context<{ user: { id: string } }>(),
}))

let last: unknown = null
let payer: unknown = {}
const payFor = mock(() => Effect.sync(() => payer))
const start = mock(() => Effect.succeed(null))
const services = await ManagedRuntime.make(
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
    Layer.succeed(ChatTurn, { start } as never),
    permissions.layer({ ai: { chat: { use: true } } } as never)
  )
).context()

const { attachStream } = await import('./attach-stream')

const attach = async (providerId?: string) => {
  payFor.mockClear()
  start.mockClear()
  const stream = await call(
    attachStream,
    {
      chatId: '0190a000-0000-7000-8000-000000000001',
      ...(providerId && { providerId }),
    },
    {
      context: {
        'effect/context': services,
        user: { id: 'member' },
      } as never,
    }
  )
  return Array.fromAsync(stream)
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

  await expect(attach()).rejects.toMatchObject({ code: 'AI_BUDGET_SPENT' })
  expect(start).not.toHaveBeenCalled()
  payer = {}
})

test('an answered chat restarts nothing and asks nobody to pay', async () => {
  last = { metadata: null, role: 'assistant' }

  expect(await attach()).toEqual([])
  expect(payFor).not.toHaveBeenCalled()
})
