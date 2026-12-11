import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { Conflict } from '@tamery/shared/errors/http'
import { Effect } from 'effect'
import { RpcClientError } from 'effect/rpc'

import type { LimitWait } from './limit-waits'

const retried: unknown[] = []
mock.module('./retry-turn', () => ({
  retryTurn: (turn: unknown) => Effect.sync(() => retried.push(turn)),
}))
const { createLimitResume } = await import('./limit-waits')

let stored: Record<string, LimitWait> = {}
let live: AppUIMessage[] = []
let error: unknown
let cleared = 0
let synced: Promise<unknown> = Promise.resolve()
const ready = { stateWhenReady: () => synced, toArray: [] }
const resumeChats = createLimitResume({
  capture: () => {},
  getChat: (data) =>
    ({
      ...data,
      clearError: () => {
        cleared += 1
      },
      get error() {
        return error
      },
      messages: live,
    }) as never,
  getCollections: () =>
    ({
      chatsCollection: { ...ready, has: (id: string) => id !== 'deleted' },
      chatsMessagesCollection: ready,
      chatsMessagesPartsCollection: ready,
    }) as never,
  proceed: () => {},
  waits: {
    get: () => stored,
    set: (update) => {
      stored = update(stored)
    },
  },
})
const resume = (...chatIds: string[]) => Effect.runPromise(resumeChats(chatIds))
const pick = { effort: 'high', model: 'claude-opus' } as const
const wait = (resumeAt: number): LimitWait => ({
  answerIds: ['failed'],
  askedId: 'asked',
  connectionResourceId: 'resource',
  isAccepted: false,
  pick,
  providerId: 'agent-row',
  resetsAt: null,
  resumeAt,
})
const asked = (id: string): AppUIMessage => ({ id, parts: [], role: 'user' })

beforeEach(() => {
  retried.length = 0
  stored = {}
  live = [asked('asked')]
  error = undefined
  cleared = 0
  synced = Promise.resolve()
})

test('a chat whose limit reset goes on once, on the model it paused on, naming what it held then', async () => {
  stored = { chat: wait(Date.now() - 1) }
  await Promise.all([resume('chat'), resume('chat')])
  await resume('chat')

  expect(retried).toMatchObject([
    {
      chat: { chatId: 'chat', connectionResourceId: 'resource' },
      resume: { pick, resumeOf: { answerIds: ['failed'], askedId: 'asked' } },
    },
  ])
  expect(stored).toEqual({})
})

test('a chat that does not wait, or not yet, is left alone', async () => {
  stored = { chat: wait(Date.now() + 60_000) }
  await resume('chat', 'cancelled')

  expect(retried).toHaveLength(0)
  expect(Object.keys(stored)).toEqual(['chat'])
})

test('a chat deleted, or gone on as this device already knows, just stops waiting', async () => {
  stored = { chat: wait(Date.now() - 1), deleted: wait(Date.now() - 1) }
  live = [asked('asked'), asked('later')]
  await resume('chat', 'deleted')

  expect(retried).toHaveLength(0)
  expect(stored).toEqual({})
})

test('"Don\'t wait", or a newer limit, while the chats sync is never overridden', async () => {
  const sync = Promise.withResolvers<undefined>()
  synced = sync.promise
  stored = { cancelled: wait(Date.now() - 1), chat: wait(Date.now() - 1) }
  const resuming = resume('cancelled', 'chat')
  const newer = wait(Date.now() + 60_000)
  stored = { chat: newer }
  sync.resolve(undefined)
  await resuming

  expect(retried).toHaveLength(0)
  expect(stored).toEqual({ chat: newer })
})

test('a resume the network lost stays paused for a later try', async () => {
  stored = { chat: wait(Date.now() - 1) }
  error = new RpcClientError.RpcClientError({
    reason: new RpcClientError.RpcClientDefect({
      cause: null,
      message: 'offline',
    }),
  })
  await resume('chat')

  expect(retried).toHaveLength(1)
  expect(stored.chat?.resumeAt).toBeGreaterThan(Date.now())
})

test('a resume the server refuses as the chat went on elsewhere stops waiting with no error left', async () => {
  stored = { chat: wait(Date.now() - 1) }
  error = new Conflict({ message: 'This chat went on since it paused.' })
  await resume('chat')

  expect(retried).toHaveLength(1)
  expect(cleared).toBe(1)
  expect(stored).toEqual({})
})
