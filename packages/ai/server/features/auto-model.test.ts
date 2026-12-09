import { expect, mock, test } from 'bun:test'

import { APICallError } from 'ai'
import { Effect, Logger } from 'effect'

mock.module('./jev', () => ({
  askJev: () =>
    Effect.fail(
      new APICallError({
        message: 'hunter2',
        requestBodyValues: {},
        statusCode: 503,
        url: 'https://provider.test',
      })
    ),
}))

const { pickChatModel } = await import('./auto-model')
const { chatModels } = await import('../../models')
const { TAMERY_ACCOUNT } = await import('../models')

const tamery = {
  id: TAMERY_ACCOUNT,
  key: TAMERY_ACCOUNT,
  kind: 'tamery',
  name: 'Tamery credits',
  status: null,
} as const
const openai = {
  id: 'openai-key',
  key: { key: 'sk-test' },
  kind: 'openai',
  name: 'OpenAI',
  status: null,
} as const

const pickQuietly = (model: string) =>
  Effect.runPromise(
    pickChatModel({
      messages: [
        {
          id: 'm1',
          parts: [{ text: 'count users', type: 'text' }],
          role: 'user',
        },
      ] as never,
      model,
      onJevUsage: () => () => Effect.void,
      providers: [openai as never, tamery],
    }).pipe(Effect.provide(Logger.layer([])))
  )

test('a failed difficulty rating logs the provider error and falls back to the standard tier', async () => {
  const messages: unknown[] = []
  const pick = await Effect.runPromise(
    pickChatModel({
      messages: [
        {
          id: 'm1',
          parts: [{ text: 'count users', type: 'text' }],
          role: 'user',
        },
      ] as never,
      model: 'auto',
      onJevUsage: () => () => Effect.void,
      providers: [
        {
          id: TAMERY_ACCOUNT,
          key: TAMERY_ACCOUNT,
          kind: 'tamery',
          name: 'Tamery credits',
          status: null,
        },
      ],
    }).pipe(
      Effect.provide(
        Logger.layer([Logger.make(({ message }) => messages.push(message))])
      )
    )
  )
  expect(pick?.map(({ effort, model }) => [model, effort])).toEqual([
    ['anthropic/claude-sonnet-5.5', 'medium'],
    ['openai/gpt-6.2-sol', 'medium'],
    ['google/gemini-4-argon', 'medium'],
  ])
  expect(messages).toEqual([
    ['jev difficulty failed', { status: 503, type: 'AI_APICallError' }],
  ])
})

test('a series answers with its current version on the providers running its maker only', async () => {
  const claude = chatModels.find(({ provider }) => provider === 'Claude')
  const gpt = chatModels.find(({ provider }) => provider === 'OpenAI')

  expect(
    await Promise.all(
      [claude, gpt].map((model) => pickQuietly(model?.series ?? ''))
    )
  ).toMatchObject([
    [{ model: claude?.id, provider: tamery }],
    [
      { model: gpt?.id, provider: openai },
      { model: gpt?.id, provider: tamery },
    ],
  ])
})

test('an id or a series Tamery no longer lists is unavailable, never Auto', async () => {
  const [model] = chatModels

  expect(
    await Promise.all([model.id, 'openai/gpt-retired'].map(pickQuietly))
  ).toEqual([null, null])
})

const pickAuto = (messages: unknown[]) =>
  Effect.runPromise(
    pickChatModel({
      messages: messages as never,
      model: 'auto',
      onJevUsage: () => () => Effect.void,
      providers: [tamery],
    }).pipe(Effect.provide(Logger.layer([])))
  )

const user = (id: string, text: string) => ({
  id,
  parts: [{ text, type: 'text' }],
  role: 'user',
})

test('Auto keeps its tier after an answer that stopped before naming a model, or that a fallback gave', async () => {
  const pick = await pickAuto([
    user('m1', 'compare the two databases'),
    {
      id: 'm2',
      metadata: { effort: 'high', model: 'anthropic/claude-opus-5.5' },
      parts: [],
      role: 'assistant',
    },
    user('m3', 'and now?'),
    {
      id: 'm4',
      metadata: { model: 'openai/gpt-6.2-sol' },
      parts: [],
      role: 'assistant',
    },
    user('m5', 'go on'),
    { id: 'm6', metadata: {}, parts: [], role: 'assistant' },
    user('m7', 'count users'),
  ])
  expect(pick?.[0].model).toBe('anthropic/claude-opus-5.5')
})

test('Continue carries on at the model and effort of the answer it continues', async () => {
  const pick = await pickAuto([
    user('m1', 'compare the two databases'),
    {
      id: 'm2',
      metadata: { effort: 'high', model: 'anthropic/claude-opus-5.5' },
      parts: [],
      role: 'assistant',
    },
    user('m3', 'Continue'),
  ])
  expect(pick?.[0]).toMatchObject({
    effort: 'high',
    model: 'anthropic/claude-opus-5.5',
  })
})
