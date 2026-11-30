import { expect, mock, test } from 'bun:test'

import { relations } from '@tamery/db'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { Db } from '~/platform/db'

const call = {
  input: { statement: 'select 1' },
  state: 'input-available',
  toolCallId: 'call-1',
  type: 'tool-execute',
}
const stored = [{ id: 'part-1', order: 0, part: call }]
const updates: unknown[] = []
const lookups: { params: unknown[] }[] = []
const built = drizzle.mock({ relations })
const query = {
  query: {
    chatsMessages: {
      findFirst: (
        config: Parameters<typeof built.query.chatsMessages.findFirst>[0]
      ) => {
        lookups.push(built.query.chatsMessages.findFirst(config).toSQL())
        return Promise.resolve()
      },
    },
  },
  select: () => ({
    from: () => ({
      innerJoin: () => ({ where: () => Promise.resolve(stored) }),
    }),
  }),
  update: () => ({
    set: (value: unknown) => {
      updates.push(value)
      return { where: () => ({ returning: () => Promise.resolve([]) }) }
    },
  }),
}
mock.module('./publishers', () => ({
  chatsMessagesPartsPublisher: { publish: mock() },
  chatsMessagesPublisher: { publish: mock() },
  chatsPublisher: { publish: mock() },
}))

const { ChatCompaction } = await import('./compaction')
const { ChatPersist } = await import('./persist')
const { SafeEntries } = await import('~/modules/safe-storage')

const card = { name: 'Card', value: '4111111111111111' }
const protocol = { name: 'Protocol', value: 'tool-execute' }

const chatPersist = await ManagedRuntime.make(
  ChatPersist.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(Db, {
          transaction: (run) => run,
          use: (use) => Effect.promise(() => use(query as never)),
        }),
        Layer.succeed(ChatCompaction, {} as never),
        Layer.succeed(SafeEntries, {
          values: () => Effect.succeed([card, protocol]),
        } as never)
      )
    )
  )
).runPromise(ChatPersist)

const answer = (part: object) =>
  Effect.runPromise(
    chatPersist.persistToolOutputs({
      chatId: 'chat',
      message: { id: 'message', parts: [part], role: 'assistant' } as never,
      userId: 'user',
    })
  )

test('a window fills in a tool call output and never its input', async () => {
  const output = { ...call, output: { rows: [] }, state: 'output-available' }

  await answer({ ...output, input: { statement: 'drop table users' } })
  await answer({ ...call, state: 'input-available' })
  expect(updates).toEqual([])

  await answer(output)
  expect(updates).toEqual([{ part: output }])
})

test('a stored output never holds a safe storage value, so the model never reads it', async () => {
  updates.length = 0
  await answer({
    ...call,
    errorText: 'invalid input syntax: "4111111111111111"',
    state: 'output-error',
  })
  await answer({
    ...call,
    output: [{ columns: ['number'], rows: [['4111111111111111']] }],
    state: 'output-available',
  })

  expect(updates).toEqual([
    {
      part: {
        ...call,
        errorText: 'invalid input syntax: "[safe:Card]"',
        state: 'output-error',
      },
    },
    {
      part: {
        ...call,
        output: [{ columns: ['number'], rows: [['[safe:Card]']] }],
        state: 'output-available',
      },
    },
  ])
})

test('redaction touches only the output, never the call it answers', async () => {
  updates.length = 0
  const output = {
    ...call,
    output: [{ columns: ['tool-execute'], rows: [['tool-execute']] }],
    state: 'output-available',
  }
  await answer(output)

  expect(updates).toEqual([
    {
      part: {
        ...call,
        output: [{ columns: ['[safe:Protocol]'], rows: [['[safe:Protocol]']] }],
        state: 'output-available',
      },
    },
  ])
})

const stop = (messageId?: string) =>
  Effect.runPromise(
    chatPersist.markStopped({ chatId: 'chat', messageId, userId: 'user' })
  )

test('a stop before the turn knows its question flags the latest one', async () => {
  await stop()
  await stop('asked')
  expect(lookups.map(({ params }) => params)).toEqual([
    ['chat', 'user', 1],
    ['chat', 'asked', 'user', 1],
  ])
})
