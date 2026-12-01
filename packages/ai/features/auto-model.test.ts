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
const { chatModels, TAMERY_ACCOUNT } = await import('../models')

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
      providers: [
        {
          id: TAMERY_ACCOUNT,
          key: TAMERY_ACCOUNT,
          kind: 'tamery',
          name: 'Tamery credits',
          status: null,
        },
      ],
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
  expect(pick?.auto).toBe(true)
  expect(messages).toEqual([
    ['jev difficulty failed', { status: 503, type: 'AI_APICallError' }],
  ])
})

test("a series answers with its current version, and anything else Tamery doesn't list with Auto", async () => {
  const [model] = chatModels
  const picks = await Promise.all(
    [model.series, model.id, 'openai/gpt-retired'].map(pickQuietly)
  )

  expect(picks).toMatchObject([
    { auto: false, candidates: [{ model: model.id }] },
    { auto: true },
    { auto: true },
  ])
})
