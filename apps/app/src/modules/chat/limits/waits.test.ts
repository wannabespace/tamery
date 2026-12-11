import { beforeEach, expect, mock, setSystemTime, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'

const stored = new Map<string, string>()
const storage = {
  getItem: (key: string) => stored.get(key) ?? null,
  removeItem: (key: string) => stored.delete(key),
  setItem: (key: string, value: string) => stored.set(key, value),
}
Object.assign(globalThis, {
  StorageEvent: Event,
  localStorage: storage,
  window: {
    addEventListener: () => {},
    dispatchEvent: () => true,
    localStorage: storage,
    location: { href: 'https://app.test' },
    removeEventListener: () => {},
  },
})
mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: () => {} },
}))
const {
  acceptWait,
  forgetLimits,
  getSkipped,
  limitWaitsValue,
  skipProvider,
  stopWaiting,
  waitForLimit,
  waitIfLimited,
} = await import('./waits')

const NOW = 1_000_000_000_000
const MINUTE = 60_000
const chat = {
  chatId: 'chat',
  connectionResourceId: 'resource',
  pick: { model: 'auto' },
}
const messages: AppUIMessage[] = [{ id: 'asked', parts: [], role: 'user' }]
const wait = (resetsAt: number | null) =>
  waitForLimit(chat, {
    kind: 'agent',
    messages,
    providerId: 'agent-row',
    resetsAt,
  })
const waiting = () => limitWaitsValue.get().chat

beforeEach(() => {
  setSystemTime(NOW)
  forgetLimits('chat')
})

test('a chat goes on just after its limit resets', () => {
  wait(NOW + 60 * MINUTE)

  expect(waiting()).toMatchObject({ resetsAt: NOW + 60 * MINUTE })
  expect(waiting()?.resumeAt).toBeGreaterThan(NOW + 60 * MINUTE)
  expect(waiting()?.resumeAt).toBeLessThan(NOW + 61 * MINUTE)
})

test('agreeing to wait keeps the time the chat goes on', () => {
  wait(NOW + 60 * MINUTE)
  const { resumeAt } = waiting() ?? {}
  acceptWait('chat')
  acceptWait('another')

  expect(waiting()).toMatchObject({ isAccepted: true, resumeAt })
  expect(limitWaitsValue.get().another).toBeUndefined()
})

test('a limit with no reset is tried again later, and a reset this clock thinks past goes on soon', () => {
  wait(null)
  expect(waiting()).toMatchObject({
    resetsAt: null,
    resumeAt: NOW + 30 * MINUTE,
  })

  wait(NOW - MINUTE)
  expect(waiting()).toMatchObject({ resetsAt: NOW - MINUTE })
  expect(waiting()?.resumeAt).toBeLessThan(NOW + MINUTE)
})

test('a chat the user moved off a provider skips it only until its limit resets', () => {
  wait(NOW + 60 * MINUTE)
  const limited = waiting()
  if (limited) {
    skipProvider('chat', limited)
  }
  stopWaiting('chat')

  expect(waiting()).toBeUndefined()
  expect(getSkipped('chat')).toEqual(['agent-row'])
  expect(getSkipped('another')).toEqual([])
  setSystemTime(NOW + 61 * MINUTE)
  expect(getSkipped('chat')).toEqual([])
})

const resetsAt = NOW + 60 * MINUTE
const answer = (
  status: string,
  failed: { kind?: string; resetsAt?: number }
): AppUIMessage =>
  ({
    id: 'answer',
    metadata: {
      failedProviders: [
        { id: 'key', kind: 'openai', name: 'OpenAI', status, ...failed },
      ],
    },
    parts: [],
    role: 'assistant',
  }) as AppUIMessage
const answered = [...messages, answer('limited', { resetsAt })]

test('a turn waits on the server only when it failed on a limit whose reset its provider told', () => {
  for (const message of [
    answer('limited', {}),
    answer('limited', { kind: 'tamery', resetsAt }),
    answer('invalid', { resetsAt }),
  ]) {
    waitIfLimited(chat, { isError: true, message, messages: answered })
  }
  waitIfLimited(chat, {
    isError: false,
    message: answer('limited', { resetsAt }),
    messages: answered,
  })
  expect(waiting()).toBeUndefined()

  waitIfLimited(chat, {
    isError: true,
    message: answer('limited', { resetsAt }),
    messages: answered,
  })
  expect(waiting()).toMatchObject({
    answerIds: ['answer'],
    askedId: 'asked',
    pick: { model: 'auto' },
    providerId: 'key',
    resetsAt,
  })
})
