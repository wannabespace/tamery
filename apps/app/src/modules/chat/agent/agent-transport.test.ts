import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { makeRemoteAgent } from '@tamery/chat/remote-agent'
import type { AgentReport } from '@tamery/shared/ai/agent-report'
import {
  AGENT_BUSY_ERROR,
  AGENT_HOST_FULL_ERROR,
  AGENT_SIGNED_OUT_ERROR,
} from '@tamery/shared/ai/provider'
import type { RemoteAgentItem } from '@tamery/shared/ai/remote-agent'
import { REMOTE_TEXT_TOO_LONG_ERROR } from '@tamery/shared/ai/remote-agent'
import { Conflict } from '@tamery/shared/errors/http'
import { Effect, Layer, ManagedRuntime, Stream } from 'effect'

const limitsModule = await import('@tamery/ai/limits')
mock.module('@tamery/ai/limits', () => ({
  ...limitsModule,
  CHAT_LIMITS: { ...limitsModule.CHAT_LIMITS, firstWordMs: 20 },
}))
const saved: unknown[] = []
const recorded: unknown[] = []
let saveFails = false
let saveRefusal: unknown = null
let saveWait: Promise<void> | null = null
let pins: Record<string, string> = {}
mock.module('../stores', () => ({
  chatProviderPinsValue: { get: () => pins },
}))
mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: () => {} },
}))
const played: string[] = []
mock.module('../sounds/sounds', () => ({
  playChatSound: (sound: string) => Effect.sync(() => played.push(sound)),
}))
mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))
const { ApiClient } = await import('~/core/api/api')
mock.module('~/core/runtime/runtime', () => ({
  runtime: ManagedRuntime.make(
    Layer.succeed(ApiClient, {
      RecordAgentFailure: (input: unknown) =>
        Effect.sync(() => recorded.push(input)),
      SaveAgentTurn: (input: unknown) =>
        Effect.suspend(() => {
          saved.push(input)
          if (saveRefusal) {
            return Effect.fail(saveRefusal)
          }
          if (saveFails) {
            return Effect.fail(new Error('offline'))
          }
          return saveWait
            ? Effect.promise(() => saveWait ?? Promise.resolve())
            : Effect.void
        }),
    } as never)
  ),
}))
const toasts: { action: { onClick: () => unknown } }[] = []
mock.module('sonner', () => ({
  toast: {
    error: (_message: string, options: (typeof toasts)[number]) => {
      toasts.push(options)
    },
  },
}))
const prompts: unknown[] = []
let listener: ((event: unknown) => void) | null = null
type Reply =
  | { kind: 'answered'; report: AgentReport }
  | { kind: 'failed'; message: string }
  | { kind: 'limited'; resetsAt: number | null }
const done = (report: AgentReport = {}): Reply => ({ kind: 'answered', report })
let answer: () => Promise<Reply> = () => Promise.resolve(done())
let limits: { label: string; resetsAt: number | null; used: number }[] = []
let cancelled: Promise<unknown> = Promise.resolve()
Object.assign(globalThis, {
  window: {
    electron: {
      acp: {
        cancel: () => cancelled,
        onEvent: (next: (event: unknown) => void) => {
          listener = next
          return () => {
            listener = null
          }
        },
        prompt: (prompt: unknown) => {
          prompts.push(prompt)
          return answer()
        },
        refreshLimits: () => Promise.resolve(limits),
      },
    },
  },
})

const { runtime } = await import('~/core/runtime/runtime')
const { getResetsAt, localAgent, remoteAsks, saveAgentAnswer, sendToAgent } =
  await import('./agent-transport')

const provider = { agentId: 'claude', id: 'agent-row', name: 'Claude Code' }
const turn = { chatId: 'chat', connectionResourceId: 'resource' }
const asked: AppUIMessage = {
  id: 'asked',
  parts: [{ text: 'Rename the column', type: 'text' }],
  role: 'user',
}
const fallbackChunks = [{ type: 'start' }, { type: 'finish' }] as const
const fallBack = mock(() =>
  Effect.succeed(
    new ReadableStream({
      start: (controller) => {
        for (const chunk of fallbackChunks) {
          controller.enqueue(chunk)
        }
        controller.close()
      },
    })
  )
)
const codexFailed = {
  id: 'codex-row',
  kind: 'agent',
  name: 'Codex',
  status: 'invalid',
} as const
const send = (fresh = false, runner = localAgent()) =>
  runtime.runPromise(
    sendToAgent({
      ...turn,
      runner: runner ?? Effect.runSync(Effect.die('no agent runner')),
      abortSignal: undefined,
      failedProviders: [codexFailed],
      fallBack,
      fresh,
      history: null,
      message: asked,
      provider,
      resumeOf: undefined,
    })
  )
const say = (text: string) =>
  listener?.({
    chatId: 'chat',
    event: {
      kind: 'update',
      update: {
        content: { text, type: 'text' },
        sessionUpdate: 'agent_message_chunk',
      },
    },
  })

beforeEach(() => {
  played.length = 0
  saveRefusal = null
  saveWait = null
  saved.length = 0
  prompts.length = 0
  toasts.length = 0
  saveFails = false
  answer = () => Promise.resolve(done())
  limits = []
  recorded.length = 0
  fallBack.mockClear()
})

test('the question is saved before the agent hears it, so a closed window keeps it', async () => {
  await Array.fromAsync(await send(true))

  expect(saved).toEqual([
    { ...turn, messages: [asked], providerId: 'agent-row' },
  ])
  expect(prompts).toEqual([
    {
      agentId: 'claude',
      chatId: 'chat',
      fresh: true,
      history: null,
      text: 'Rename the column',
    },
  ])
})

test('a question Tamery cannot save never reaches the agent and goes to the next provider', async () => {
  saveFails = true

  expect(await Array.fromAsync(await send())).toEqual([...fallbackChunks])
  expect(prompts).toHaveLength(0)
  expect(fallBack).toHaveBeenCalledTimes(1)
})

test('a question resumed after its chat went on on another device is refused before the agent, with no provider after it', async () => {
  saveRefusal = new Conflict({ message: 'This chat went on since it paused.' })

  await expect(Array.fromAsync(await send())).rejects.toBe(saveRefusal)
  expect(prompts).toHaveLength(0)
  expect(fallBack).not.toHaveBeenCalled()
  expect(recorded).toHaveLength(0)
})

test('an agent that fails before its first word hands the turn to the next provider', async () => {
  answer = () => Promise.reject(new Error('Usage limit reached'))

  expect(await Array.fromAsync(await send())).toEqual([...fallbackChunks])
  expect(fallBack).toHaveBeenCalledTimes(1)
})

test('the agents that failed before this one reach the window with its first word', async () => {
  answer = () => {
    say('Renaming')
    return Promise.resolve(done())
  }

  const [start] = await Array.fromAsync(await send())

  expect(start).toMatchObject({
    messageMetadata: {
      failedProviders: [codexFailed],
      provider: { id: 'agent-row', kind: 'agent', name: 'Claude Code' },
    },
    type: 'start',
  })
})

const failedWith = async () => {
  fallBack.mockClear()
  await Array.fromAsync(await send())
  return (fallBack.mock.calls[0] as unknown[] | undefined)?.[1]
}

test('an agent that fails before its first word says why: not signed in, or no answer', async () => {
  answer = () => Promise.reject(new Error(AGENT_SIGNED_OUT_ERROR))
  const signedOut = await failedWith()
  answer = () => Promise.reject(new Error('Agent crashed'))
  const unanswered = await failedWith()

  const agent = { id: 'agent-row', kind: 'agent', name: 'Claude Code' }
  expect([signedOut, unanswered]).toEqual([
    { ...agent, status: 'invalid' },
    { ...agent, status: 'unavailable' },
  ])
  expect(recorded).toMatchObject([
    { id: 'agent-row', status: 'invalid' },
    { id: 'agent-row', status: 'unavailable' },
  ])
})

test('a plan limit waits for the user instead of spending on the next provider, before and after the first word', async () => {
  answer = () => Promise.resolve({ kind: 'limited', resetsAt: 5000 })
  const limited = {
    _tag: 'AgentLimited',
    providerId: 'agent-row',
    resetsAt: 5000,
  }
  await expect(Array.fromAsync(await send())).rejects.toMatchObject(limited)
  answer = () => {
    say('Renaming')
    return Promise.resolve({ kind: 'limited', resetsAt: 5000 })
  }
  await expect(Array.fromAsync(await send())).rejects.toMatchObject(limited)

  expect(fallBack).not.toHaveBeenCalled()
  expect(recorded).toMatchObject([
    { id: 'agent-row', status: 'limited' },
    { id: 'agent-row', status: 'limited' },
  ])
})

test('a limit that does not say when it resets pauses at once, and its reset is the last of the limits reached', async () => {
  answer = () => Promise.resolve({ kind: 'limited', resetsAt: null })
  limits = [
    { label: '5-hour limit', resetsAt: 1000, used: 100 },
    { label: 'Weekly limit', resetsAt: 2000, used: 100 },
    { label: 'Weekly Opus limit', resetsAt: 3000, used: 40 },
  ]

  await expect(Array.fromAsync(await send())).rejects.toMatchObject({
    agentId: 'claude',
    resetsAt: null,
  })
  expect(await Effect.runPromise(getResetsAt('claude'))).toBe(2000)
})

test('an agent that words its failure as an answer hands the turn on, or shows the error after real words', async () => {
  const failed = { kind: 'failed', message: 'stream disconnected' } as const
  answer = () => Promise.resolve(failed)
  expect(await failedWith()).toMatchObject({ status: 'unavailable' })

  answer = () => {
    say('Renaming')
    return Promise.resolve(failed)
  }
  expect(await failedWith()).toMatchObject({ status: 'unavailable' })

  answer = () => {
    say('Renaming')
    say(' the column')
    return Promise.resolve(failed)
  }
  await expect(Array.fromAsync(await send())).rejects.toThrow(
    'stream disconnected'
  )
})

test('a first word held back still counts as heard, so a slow answer after it is not cut', async () => {
  answer = async () => {
    say('Renaming')
    await Bun.sleep(40)
    say(' the column')
    return done()
  }

  const output = await Array.fromAsync(await send())

  expect(fallBack).not.toHaveBeenCalled()
  expect(output).toMatchObject([
    { type: 'start' },
    { type: 'start-step' },
    { type: 'text-start' },
    { delta: 'Renaming', type: 'text-delta' },
    { delta: ' the column', type: 'text-delta' },
    { type: 'text-end' },
    { type: 'finish-step' },
    { type: 'finish' },
  ])
})

test('a chat another window is answering is no failure of the agent', async () => {
  answer = () => Promise.reject(new Error(AGENT_BUSY_ERROR))

  await expect(Array.fromAsync(await send())).rejects.toThrow(AGENT_BUSY_ERROR)
  expect(fallBack).not.toHaveBeenCalled()
  expect(recorded).toHaveLength(0)
})

test('a computer already answering all the chats it takes says so, with no failure of the agent', async () => {
  answer = () =>
    Promise.resolve({ kind: 'failed', message: AGENT_HOST_FULL_ERROR })

  await expect(Array.fromAsync(await send())).rejects.toThrow(
    AGENT_HOST_FULL_ERROR
  )
  expect(fallBack).not.toHaveBeenCalled()
  expect(recorded).toHaveLength(0)
})

test('a message longer than another computer takes never leaves, and says so, with no failure of the agent', async () => {
  let runs = 0
  const remote = makeRemoteAgent(() => {
    runs += 1
    return Stream.never
  })
  const long: AppUIMessage = {
    ...asked,
    parts: [{ text: 'a'.repeat(100_001), type: 'text' }],
  }

  await expect(
    Array.fromAsync(
      await runtime.runPromise(
        sendToAgent({
          ...turn,
          abortSignal: undefined,
          failedProviders: [],
          fallBack,
          fresh: false,
          history: null,
          message: long,
          provider,
          resumeOf: undefined,
          runner: remote,
        })
      )
    )
  ).rejects.toThrow(REMOTE_TEXT_TOO_LONG_ERROR)
  expect(runs).toBe(0)
  expect(fallBack).not.toHaveBeenCalled()
  expect(recorded).toHaveLength(0)
})

test('an agent that ends its turn without a word, or only an empty one, fails like any other and hands the turn on', async () => {
  const silent = await failedWith()
  answer = () => {
    say('')
    return Promise.resolve(done())
  }
  const blank = await failedWith()

  const agent = { id: 'agent-row', kind: 'agent', name: 'Claude Code' }
  expect([silent, blank]).toEqual([
    { ...agent, status: 'unavailable' },
    { ...agent, status: 'unavailable' },
  ])
})

test('what the agent reports about its answer ends it', async () => {
  answer = () => {
    say('Renaming')
    return Promise.resolve(done({ model: 'Opus 5.5', tokens: 1200 }))
  }

  const output = await Array.fromAsync(await send())

  expect(output.at(-1)).toMatchObject({
    messageMetadata: { agent: { model: 'Opus 5.5', tokens: 1200 } },
    type: 'finish',
  })
})

test('an empty first word does not count, the next real one answers', async () => {
  answer = () => {
    say('')
    say('Renaming')
    return Promise.resolve(done())
  }

  const output = await Array.fromAsync(await send())

  expect(fallBack).not.toHaveBeenCalled()
  expect(output).toMatchObject([
    { type: 'start' },
    { type: 'start-step' },
    { type: 'text-start' },
    { delta: 'Renaming', type: 'text-delta' },
    { type: 'text-end' },
    { type: 'finish-step' },
    { type: 'finish' },
  ])
})

test('a word or an end that comes after the first-word timeout stays out of the answer', async () => {
  answer = async () => {
    await Bun.sleep(40)
    say('Late')
    return done()
  }

  const output = await Array.fromAsync(await send())
  await Bun.sleep(60)

  expect(output).toEqual([...fallbackChunks])
  expect(fallBack).toHaveBeenCalledTimes(1)
  expect(listener).toBeNull()
})

test('Stop before the first word is not a failure and hands nothing on', async () => {
  const stopped = Promise.withResolvers<Reply>()
  answer = () => stopped.promise
  const stream = await send()
  await Bun.sleep(1)
  await stream.cancel()
  stopped.resolve(done())
  await Bun.sleep(40)

  expect(fallBack).not.toHaveBeenCalled()
})

test('an agent that fails mid-answer shows the error instead of mixing in another provider', async () => {
  answer = () => {
    say('Renaming')
    say(' the column')
    return Promise.reject(new Error('Agent crashed'))
  }

  await expect(Array.fromAsync(await send())).rejects.toThrow('Agent crashed')
  expect(fallBack).not.toHaveBeenCalled()
})

test('an answer that fails to save says so and saves again on Retry', async () => {
  saveFails = true
  const reply: AppUIMessage = {
    id: 'answer',
    parts: [{ text: 'Done', type: 'text' }],
    role: 'assistant',
  }
  await runtime.runPromise(
    saveAgentAnswer({ ...turn, messages: [asked, reply], provider })
  )
  expect(toasts).toHaveLength(1)

  saveFails = false
  await toasts[0]?.action.onClick()
  expect(saved).toHaveLength(2)
  expect(toasts).toHaveLength(1)
})

test('an answer asks for an AI title only in a chat not pinned to its agent', async () => {
  const reply: AppUIMessage = {
    id: 'answer',
    parts: [{ text: 'Done', type: 'text' }],
    role: 'assistant',
  }
  const save = () =>
    runtime.runPromise(
      saveAgentAnswer({ ...turn, messages: [asked, reply], provider })
    )
  await save()
  pins = { [turn.chatId]: provider.id }
  await save()
  pins = {}
  expect(saved.slice(-2)).toMatchObject([{ aiTitle: true }, { aiTitle: false }])
})

test('a message sent right after Stop waits until the agent takes the cancel', async () => {
  const cancel = Promise.withResolvers()
  cancelled = cancel.promise
  answer = () => Promise.withResolvers<Reply>().promise
  const stopped = await send()
  await Bun.sleep(1)
  await stopped.cancel()

  answer = () => Promise.resolve(done())
  const next = Array.fromAsync(await send())
  await Bun.sleep(1)
  expect(prompts).toHaveLength(1)

  cancel.resolve(null)
  await next
  expect(prompts).toHaveLength(2)
  cancelled = Promise.resolve()
})

test('a permission request from the agent plays the Allow sound', async () => {
  answer = () => {
    listener?.({
      chatId: 'chat',
      event: {
        id: 'ask-1',
        kind: 'permission',
        toolCall: { kind: 'execute', title: 'rm -rf build', toolCallId: 'c' },
      },
    })
    return Promise.resolve(done())
  }

  await Array.fromAsync(await send())

  expect(played).toEqual(['warning'])
})

const said = (text: string): RemoteAgentItem => ({
  event: {
    kind: 'update',
    update: {
      content: { text, type: 'text' },
      sessionUpdate: 'agent_message_chunk',
    },
  },
  kind: 'event',
})

test('an agent on another computer answers through its stream, and only that computer answers its asks', async () => {
  const ran: unknown[] = []
  const remote = makeRemoteAgent((prompt) => {
    ran.push(prompt)
    return Stream.make<RemoteAgentItem[]>(
      {
        event: {
          id: 'ask-remote',
          kind: 'permission',
          toolCall: { kind: 'execute', title: 'rm -rf build', toolCallId: 'c' },
        },
        kind: 'event',
      },
      said('Done.'),
      { answer: { kind: 'answered', report: {} }, kind: 'answer' }
    )
  })

  const chunks = await Array.fromAsync(await send(false, remote))

  expect(ran).toHaveLength(1)
  expect(prompts).toHaveLength(0)
  expect(remoteAsks.get().has('ask-remote')).toBe(true)
  expect(chunks).toContainEqual(expect.objectContaining({ delta: 'Done.' }))
  expect(saved).toHaveLength(1)
})

test('Stop ends the turn on the other computer', async () => {
  const stopped = Promise.withResolvers<boolean>()
  const remote = makeRemoteAgent(() =>
    Stream.make(said('Thinking')).pipe(
      Stream.concat(Stream.never),
      Stream.ensuring(Effect.sync(() => stopped.resolve(true)))
    )
  )
  const answering = await send(false, remote)
  await Bun.sleep(5)
  await answering.cancel()

  expect(await stopped.promise).toBe(true)
})

test('Stop while the question is still saving never starts the agent on the other computer', async () => {
  const saving = Promise.withResolvers<undefined>()
  saveWait = saving.promise
  let runs = 0
  const remote = makeRemoteAgent(() => {
    runs += 1
    return Stream.never
  })
  const answering = await send(false, remote)
  await answering.cancel()
  saving.resolve(undefined)
  await Bun.sleep(5)

  expect(saved).toHaveLength(1)
  expect(runs).toBe(0)
})

test('a turn the other computer ends without an answer fails and hands the turn on', async () => {
  const remote = makeRemoteAgent(() => Stream.empty)

  expect(await Array.fromAsync(await send(false, remote))).toEqual([
    ...fallbackChunks,
  ])
})
