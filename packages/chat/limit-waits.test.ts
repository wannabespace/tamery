import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'

import type { LimitWait } from './limit-waits'

const retried: unknown[] = []
mock.module('./retry-turn', () => ({
  retryTurn: (turn: unknown) => {
    retried.push(turn)
    return Promise.resolve()
  },
}))
const { createLimitResume } = await import('./limit-waits')

let stored: Record<string, LimitWait> = {}
let live: AppUIMessage[] = []
const ready = { stateWhenReady: () => Promise.resolve(), toArray: [] }
const resume = createLimitResume({
  capture: () => {},
  getChat: (data) => ({ ...data, messages: live }) as never,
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
const wait = (resumeAt: number): LimitWait => ({
  askedId: 'asked',
  connectionResourceId: 'resource',
  isAccepted: false,
  providerId: 'agent-row',
  resetsAt: null,
  resumeAt,
})
const asked = (id: string): AppUIMessage => ({ id, parts: [], role: 'user' })

beforeEach(() => {
  retried.length = 0
  stored = {}
  live = [asked('asked')]
})

test('a chat whose limit reset goes on as a failed turn, once', async () => {
  stored = { chat: wait(Date.now() - 1) }
  await resume('chat')
  await resume('chat')

  expect(retried).toMatchObject([
    {
      chat: { chatId: 'chat', connectionResourceId: 'resource' },
      failed: true,
    },
  ])
  expect(stored).toEqual({})
})

test('a chat that does not wait, or not yet, is left alone', async () => {
  stored = { chat: wait(Date.now() + 60_000) }
  await resume('chat')
  await resume('cancelled')

  expect(retried).toHaveLength(0)
  expect(Object.keys(stored)).toEqual(['chat'])
})

test('a chat deleted, or gone on on another device, just stops waiting', async () => {
  stored = { chat: wait(Date.now() - 1), deleted: wait(Date.now() - 1) }
  live = [asked('asked'), asked('later')]
  await resume('chat')
  await resume('deleted')

  expect(retried).toHaveLength(0)
  expect(stored).toEqual({})
})
