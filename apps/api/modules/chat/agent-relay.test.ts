import { expect, test } from 'bun:test'

import { ChatStream } from '@tamery/ai/server/features'
import { Effect, Layer, ManagedRuntime, Stream } from 'effect'

import type { AiProviderRow } from '~/modules/billing'
import { AiProviders } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { PostHog } from '~/platform/posthog'
import { Publisher } from '~/platform/publisher'

import type { AgentPush } from './agent-hosts'
import { AgentHosts } from './agent-hosts'
import { AgentRelay, getLeadingAgents } from './agent-relay'
import { ChatPersist } from './persist'

const row = (fields: Partial<AiProviderRow> & Pick<AiProviderRow, 'id'>) =>
  ({
    agentId: null,
    baseUrl: null,
    enabled: true,
    family: null,
    key: null,
    kind: 'openai',
    model: null,
    name: null,
    status: null,
    statusAt: null,
    ...fields,
  }) as AiProviderRow

const agent = (id: string, family: AiProviderRow['family'] = null) =>
  row({ agentId: `${id}-agent`, family, id, kind: 'agent', name: id })

test('agents lead only above the first status-free provider of the pick, and a pinned one leads alone', () => {
  const claude = agent('claude', 'Claude')
  const codex = agent('codex', 'OpenAI')
  const openai = row({ id: 'openai' })
  const below = agent('below')
  const providers = [claude, codex, openai, below]
  const ids = (data: Parameters<typeof getLeadingAgents>[1]) =>
    getLeadingAgents(providers, data).map(({ id }) => id)
  expect(ids({ failed: [] })).toEqual(['claude', 'codex'])
  expect(ids({ failed: [{ id: 'claude' }] })).toEqual(['codex'])
  expect(ids({ failed: [], model: 'anthropic/claude-opus' })).toEqual([
    'claude',
  ])
  expect(ids({ failed: [], providerId: 'below' })).toEqual(['below'])
  expect(ids({ failed: [], providerId: 'openai' })).toEqual([])
  const down = { ...openai, status: 'invalid' as const }
  expect(
    getLeadingAgents([claude, down, below], { failed: [] }).map(({ id }) => id)
  ).toEqual(['claude', 'below'])
})

const pushes = new Map<string, AgentPush[] | null>()
const stored: unknown[] = []
let released = 0

const runtime = ManagedRuntime.make(
  AgentRelay.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(AgentHosts, {
          relay: (_userId: string, turn: { agentId: string }) =>
            Effect.sync(() => {
              const list = pushes.get(turn.agentId)
              return list ? Stream.fromIterable(list) : null
            }),
        } as never),
        Layer.succeed(AiProviders, {
          recordStatus: () => Effect.void,
        } as never),
        Layer.succeed(BackgroundWork, {
          fork: (effect: Effect.Effect<void>) => effect,
        } as never),
        Layer.succeed(ChatPersist, {
          loadMessages: () => Effect.succeed([]),
          markStopped: () => Effect.void,
          persistMessage: ({ message }: { message: unknown }) =>
            Effect.sync(() => {
              stored.push(message)
              return Effect.void
            }),
        } as never),
        Layer.succeed(ChatStream, {
          begin: () =>
            Effect.succeed({
              release: Effect.sync(() => {
                released += 1
              }),
              relay: (
                build: (signal: AbortSignal) => Effect.Effect<ReadableStream>
              ) => build(new AbortController().signal),
              stopped: Effect.succeed(false),
            }),
        } as never),
        Layer.succeed(Db, {} as never),
        Layer.succeed(PostHog, null),
        Layer.succeed(Publisher, (() => ({})) as never)
      )
    )
  )
)

const relay = (providers: AiProviderRow[]) =>
  runtime.runPromise(
    Effect.andThen(AgentRelay, (agentRelay) =>
      agentRelay.answer({
        access: { aiProviders: providers, subscription: null as never },
        chat: { isSubagent: false, title: 'Chat' },
        chatId: 'chat',
        failed: [],
        persistTurn: Effect.void,
        turn: {
          id: 'question',
          parts: [{ text: 'Hi', type: 'text' }],
          role: 'user',
        },
        user: { id: 'user' },
      })
    )
  )

const text = (seq: number, delta: string, answer: AgentPush['answer'] = null) =>
  ({
    answer,
    chunks: [
      ...(seq === 0 ? [{ id: 'text-1', type: 'text-start' as const }] : []),
      { delta, id: 'text-1', type: 'text-delta' as const },
    ],
    seq,
  }) satisfies AgentPush

test('an offline computer and an agent failing before its first word pass the turn on, and the next one answers', async () => {
  pushes.clear()
  stored.length = 0
  released = 0
  pushes.set('offline-agent', null)
  pushes.set('failing-agent', [
    {
      answer: { kind: 'failed', message: 'No', status: 'invalid' },
      chunks: [],
      seq: 0,
    },
  ])
  const answered = text(1, 'lo', {
    kind: 'answered',
    report: { model: 'Opus' },
  })
  pushes.set('claude-agent', [
    text(0, 'Hel'),
    {
      ...answered,
      chunks: [...answered.chunks, { id: 'text-1', type: 'text-end' }],
    },
  ])
  const { failed, stream } = await relay([
    agent('offline'),
    agent('failing'),
    agent('claude'),
  ])
  expect(failed.map(({ id, status }) => [id, status])).toEqual([
    ['offline', 'unavailable'],
    ['failing', 'invalid'],
  ])
  expect(released).toBe(1)
  if (!stream) {
    throw new Error('no answer')
  }
  const chunks = await Effect.runPromise(
    Stream.runCollect(
      Stream.fromReadableStream({ evaluate: () => stream, onError: String })
    )
  )
  expect(chunks.map(({ type }) => type)).toEqual([
    'start',
    'start-step',
    'text-start',
    'text-delta',
    'text-delta',
    'text-end',
    'finish-step',
    'finish',
  ])
  expect(stored).toMatchObject([
    {
      metadata: {
        agent: { model: 'Opus' },
        provider: { id: 'claude', kind: 'agent' },
      },
      parts: [{ type: 'step-start' }, { state: 'done', text: 'Hello' }],
      role: 'assistant',
    },
  ])
})

test('an agent at its plan limit stops the turn instead of passing it on', async () => {
  pushes.clear()
  released = 0
  pushes.set('claude-agent', [
    { answer: { kind: 'limited', resetsAt: null }, chunks: [], seq: 0 },
  ])
  expect(relay([agent('claude'), row({ id: 'openai' })])).rejects.toMatchObject(
    { _tag: 'AgentLimitReached' }
  )
  await Bun.sleep(5)
  expect(released).toBe(1)
})
