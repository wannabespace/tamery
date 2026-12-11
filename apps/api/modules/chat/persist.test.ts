import { expect, test } from 'bun:test'

import { relations } from '@tamery/db'
import type { SQL } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'

const call = {
  input: { statement: 'select 1' },
  state: 'input-available',
  toolCallId: 'call-1',
  type: 'tool-execute',
}
const stored = [{ id: 'part-1', order: 0, part: call }]
const updates: unknown[] = []
const inserted: unknown[] = []
const lookups: { params: unknown[] }[] = []
let locked: unknown[] = []
let latest: { id: string } | null = null
let lockedAnswer: unknown[] = []
let isNewMessage = true
let resumes = true
let chat: unknown
let newest: { id: string }[] = []
const published: unknown[] = []
const publish = (...args: unknown[]) => Effect.sync(() => published.push(args))
const row = (id: string) => ({ id, messageId: 'asked' })
const built = drizzle.mock({ relations })
const query = {
  query: {
    chats: { findFirst: () => Effect.succeed(chat) },
    chatsMessages: {
      findMany: ({ limit }: { limit: number }) =>
        Effect.succeed(newest.slice(0, limit)),
      findFirst: (
        config: Parameters<typeof built.query.chatsMessages.findFirst>[0]
      ) => {
        lookups.push(built.query.chatsMessages.findFirst(config).toSQL())
        return Effect.succeed(latest)
      },
    },
  },
  insert: () => ({
    values: (value: unknown) => ({
      onConflictDoNothing: () => ({
        returning: () => Effect.succeed(isNewMessage ? [row('asked')] : []),
      }),
      returning: () => {
        inserted.push(value)
        return Effect.succeed([row('part')])
      },
    }),
  }),
  select: (columns: Parameters<typeof built.select>[0]) => ({
    from: (table: Parameters<ReturnType<typeof built.select>['from']>[0]) => ({
      innerJoin: () => ({ where: () => Effect.succeed(stored) }),
      where: (where: SQL) => ({
        for: () => Effect.succeed(lockedAnswer),
        orderBy: (order: SQL) => ({
          limit: (limit: number) => ({
            for: () => {
              lookups.push(
                built
                  .select(columns)
                  .from(table)
                  .where(where)
                  .orderBy(order)
                  .limit(limit)
                  .toSQL()
              )
              return Effect.succeed(locked)
            },
          }),
        }),
      }),
    }),
  }),
  update: () => ({
    set: (value: unknown) => {
      updates.push(value)
      return { where: () => ({ returning: () => Effect.succeed([]) }) }
    },
  }),
}

const { ChatStream } = await import('@tamery/ai/server/features')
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
          ...query,
          transaction: (run: () => unknown) => run(),
        } as never),
        Layer.succeed(ChatCompaction, {} as never),
        Layer.succeed(ChatStream, {
          resumesStop: (_chatId: string, toolCallIds: string[]) =>
            Effect.sync(() => resumes && toolCallIds.length > 0),
        } as never),
        Layer.succeed(Publisher, () => ({ publish }) as never),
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

test('a chat whose newest message awaits the user is flagged on its row, so the list never loads transcripts', async () => {
  const lastMessageAt = new Date(1)
  const messages = [{ createdAt: lastMessageAt, parts: [{ part: call }] }]
  updates.length = 0
  chat = { lastMessageAt: null, messages, status: null }
  await answer({ ...call, state: 'input-available' })
  chat = { lastMessageAt, messages, status: 'waiting' }
  await answer({ ...call, state: 'input-available' })
  chat = undefined

  expect(updates).toEqual([{ lastMessageAt, status: 'waiting' }])
})

const stop = (messageId?: string) =>
  Effect.runPromise(
    chatPersist.markStopped({ chatId: 'chat', messageId, userId: 'user' })
  )

test('a stop before the turn knows its question flags the latest one', async () => {
  lookups.length = 0
  await stop()
  await stop('asked')
  expect(lookups.map(({ params }) => params)).toEqual([
    ['chat', 'user', 1],
    ['chat', 'asked', 'user', 1],
  ])
})

test('a metadata patch merges into the locked row, keeping what the server wrote', async () => {
  updates.length = 0
  locked = [{ id: 'answer', metadata: { rating: 'down', suggestion: 'Next' } }]
  await Effect.runPromise(
    chatPersist.patchMetadata({
      patch: { rating: undefined },
      userId: 'user',
      where: undefined,
    })
  )
  locked = []
  expect(updates).toEqual([
    { metadata: { rating: undefined, suggestion: 'Next' } },
  ])
})

test('a rolled-back outer transaction publishes nothing, and a commit publishes the turn', async () => {
  published.length = 0
  const save = chatPersist.persistMessage({
    chatId: 'chat',
    message: {
      id: 'asked',
      parts: [{ text: 'Count orders', type: 'text' }],
      role: 'user',
    } as never,
    userId: 'user',
  })

  await Effect.runPromise(
    save.pipe(Effect.andThen(Effect.fail('rollback')), Effect.exit)
  )
  expect(published).toEqual([])

  await Effect.runPromise(save.pipe(Effect.flatten))
  expect(published).toEqual([
    ['user', { type: 'insert', value: row('asked') }],
    ['user', { type: 'insert', value: row('part') }],
  ])
})

test('a statement the user ran is stored without the safe storage values in its rows', async () => {
  inserted.length = 0
  const ran = {
    data: {
      connectionId: 'connection',
      error: null,
      output: [{ columns: ['number'], rows: [['4111111111111111']] }],
      resource: 'db',
      statement: 'select number from cards',
      toolCallId: null,
    },
    type: 'data-sql',
  }
  await Effect.runPromise(
    chatPersist
      .persistMessage({
        chatId: 'chat',
        message: { id: 'ran', parts: [ran], role: 'user' } as never,
        userId: 'user',
      })
      .pipe(Effect.flatten)
  )

  expect(inserted).toEqual([
    [
      {
        messageId: 'asked',
        order: 0,
        part: {
          ...ran,
          data: {
            ...ran.data,
            output: [{ columns: ['number'], rows: [['[safe:Card]']] }],
          },
        },
      },
    ],
  ])
})

const quoted = { name: 'Name', value: "O'Brien-Smith" }
const storedRow = (part: object, order = 0) => ({
  messageId: 'old',
  metadata: null,
  order,
  part,
  role: 'assistant',
})

const loadStored = (rows: object[], compaction: object | null) => {
  const chained = {
    from: () => chained,
    innerJoin: () => chained,
    orderBy: () => Effect.succeed(rows),
    where: () => chained,
  }
  return ManagedRuntime.make(
    ChatPersist.layer.pipe(
      Layer.provideMerge(ChatCompaction.layer),
      Layer.provide(
        Layer.mergeAll(
          Layer.succeed(Db, {
            query: {
              chats: { findFirst: () => Effect.succeed({ compaction }) },
            },
            select: () => chained,
          } as never),
          Layer.succeed(ChatStream, {} as never),
          Layer.succeed(Publisher, () => ({ publish }) as never),
          Layer.succeed(SafeEntries, {
            values: () => Effect.succeed([card, quoted]),
          } as never)
        )
      )
    )
  )
}

test('rows stored before a value was saved reach the model without it, and calls keep their input', async () => {
  const input = {
    statement: "select * from cards where number = '4111111111111111'",
  }
  const runtime = loadStored(
    [
      storedRow({
        data: {
          error: "invalid input: 'O''Brien-Smith'",
          output: [{ columns: ['number'], rows: [['4111111111111111']] }],
        },
        type: 'data-sql',
      }),
      storedRow(
        {
          ...call,
          input,
          output: [['4111111111111111']],
          state: 'output-available',
        },
        1
      ),
      storedRow({ text: 'The card is 4111111111111111.', type: 'text' }, 2),
    ],
    null
  )

  const [message] = await runtime.runPromise(
    Effect.andThen(ChatPersist, (persist) =>
      persist.loadMessages({ chatId: 'chat', userId: 'user' })
    )
  )

  expect(message?.parts).toEqual([
    {
      data: {
        error: "invalid input: '[safe:Name]'",
        output: [{ columns: ['number'], rows: [['[safe:Card]']] }],
      },
      type: 'data-sql',
    },
    { ...call, input, output: [['[safe:Card]']], state: 'output-available' },
    { text: 'The card is [safe:Card].', type: 'text' },
  ] as never)
})

test('a summary written before a value was saved reaches the model without it', async () => {
  const runtime = loadStored([], {
    summary: 'The user paid with 4111111111111111.',
    throughMessageId: 'old',
  })

  expect(
    await runtime.runPromise(
      Effect.andThen(ChatCompaction, (compaction) =>
        compaction.get({ chatId: 'chat', userId: 'user' })
      )
    )
  ).toEqual({
    summary: 'The user paid with [safe:Card].',
    throughMessageId: 'old',
  })
})

test('a window that changes a stored call is refused, so no step runs without its output', async () => {
  updates.length = 0
  const output = { ...call, output: { rows: [] }, state: 'output-available' }

  expect(
    await answer({ ...output, input: { statement: 'drop table users' } })
  ).toBe(false)
  expect(await answer({ ...output, toolCallId: 'call-2' })).toBe(true)
  expect(updates).toEqual([])
  expect(await answer(output)).toBe(true)
})

test('Run or an answer on a stopped turn clears the stop on its question', async () => {
  updates.length = 0
  lookups.length = 0
  locked = [{ id: 'asked', metadata: { stopped: true } }]
  latest = { id: 'message' }
  await answer({ ...call, output: { rows: [] }, state: 'output-available' })
  locked = []
  latest = null

  expect(updates).toContainEqual({ metadata: { stopped: undefined } })
  expect(lookups.at(-1)?.params).toEqual(['chat', 'user', 1])
})

test("an Auto window's change that finishes after Stop leaves the stop in place", async () => {
  updates.length = 0
  resumes = false
  locked = [{ id: 'asked', metadata: { stopped: true } }]
  latest = { id: 'message' }
  await answer({ ...call, output: { rows: [] }, state: 'output-available' })
  locked = []
  latest = null
  resumes = true

  expect(updates).toEqual([
    { part: { ...call, output: { rows: [] }, state: 'output-available' } },
  ])
})

test('an answer on an older step leaves the stop on the newer question', async () => {
  updates.length = 0
  lookups.length = 0
  locked = [{ id: 'asked', metadata: { stopped: true } }]
  latest = { id: 'newer' }
  await answer({ ...call, output: { rows: [] }, state: 'output-available' })
  locked = []
  latest = null

  expect(updates).not.toContainEqual({ metadata: { stopped: undefined } })
})

test('a read finishing after Stop leaves the stop in place', async () => {
  const read = { ...call, toolCallId: 'read-1', type: 'tool-query' }
  stored.push({ id: 'part-2', order: 1, part: read })
  updates.length = 0
  lookups.length = 0
  locked = [{ id: 'asked', metadata: { stopped: true } }]
  await answer({ ...read, output: { rows: [] }, state: 'output-available' })
  locked = []
  stored.pop()

  expect(updates).toEqual([
    { part: { ...read, output: { rows: [] }, state: 'output-available' } },
  ])
  expect(lookups).toEqual([])
})

test('Run or Decline on an MCP call after Stop clears the stop on its question', async () => {
  const mcp = {
    input: { jql: 'text ~ "orders"' },
    state: 'input-available',
    toolCallId: 'mcp-1',
    toolName: 'mcp__0a1b2c3d__search_issues',
    type: 'dynamic-tool',
  }
  stored.push({ id: 'part-3', order: 1, part: mcp as never })
  updates.length = 0
  locked = [{ id: 'asked', metadata: { stopped: true } }]
  latest = { id: 'message' }
  await answer({
    ...mcp,
    errorText: 'The user declined to run this tool.',
    state: 'output-error',
  })
  locked = []
  latest = null
  stored.pop()

  expect(updates).toContainEqual({ metadata: { stopped: undefined } })
})

test('continuing an answer keeps the rating the user gave it meanwhile', async () => {
  updates.length = 0
  isNewMessage = false
  lockedAnswer = [{ metadata: { rating: 'up' } }]
  await Effect.runPromise(
    chatPersist
      .persistMessage({
        chatId: 'chat',
        message: {
          id: 'message',
          metadata: { stopped: undefined },
          parts: [{ text: 'more', type: 'text' }],
          role: 'assistant',
        } as never,
        userId: 'user',
      })
      .pipe(Effect.flatten)
  )
  isNewMessage = true
  lockedAnswer = []

  expect(updates).toEqual([{ metadata: { rating: 'up', stopped: undefined } }])
})

test("an MCP call keeps the title it was made with through saving, reloading and the user's Run", async () => {
  const titled = {
    input: {},
    state: 'input-available',
    toolCallId: 'mcp-titled',
    toolMetadata: { title: 'Warehouse: Look up stock' },
    toolName: 'mcp__a9416ab5__qa_inventory_lookup',
    type: 'dynamic-tool',
  }
  const ran = {
    ...titled,
    output: { isError: false, text: '3 left' },
    state: 'output-available',
  }
  inserted.length = 0
  updates.length = 0
  await Effect.runPromise(
    chatPersist
      .persistMessage({
        chatId: 'chat',
        message: { id: 'answer', parts: [titled], role: 'assistant' } as never,
        userId: 'user',
      })
      .pipe(Effect.flatten)
  )
  const [reloaded] = await loadStored([storedRow(titled)], null).runPromise(
    Effect.andThen(ChatPersist, (persist) =>
      persist.loadMessages({ chatId: 'chat', userId: 'user' })
    )
  )
  stored.push({ id: 'part-4', order: 1, part: titled as never })
  await answer(ran)
  stored.pop()

  expect(inserted).toEqual([[{ messageId: 'asked', order: 0, part: titled }]])
  expect(reloaded?.parts).toEqual([titled] as never)
  expect(updates).toContainEqual({ part: ran })
})

const isPausedAt = (rows: string[], answerIds: string[]) => {
  newest = rows.map((id) => ({ id }))
  return Effect.runPromise(
    chatPersist.isPausedAt({
      chatId: 'chat',
      resumeOf: { answerIds, askedId: 'asked' },
    })
  )
}

test('a resume goes on only while nothing but the answers known at the pause follows its question', async () => {
  expect(await isPausedAt(['failed', 'asked'], ['failed'])).toBe(true)
  expect(await isPausedAt(['asked'], [])).toBe(true)
  expect(await isPausedAt(['phone-answer', 'phone-question'], ['failed'])).toBe(
    false
  )
  expect(await isPausedAt(['phone-answer', 'asked'], ['failed'])).toBe(false)
  expect(await isPausedAt([], [])).toBe(false)
})
