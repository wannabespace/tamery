import { beforeEach, expect, mock, test } from 'bun:test'

import { relations } from '@tamery/db'
import type { SQL } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Effect, Option } from 'effect'

import { storeTitle } from './turn-extras'

const built = drizzle.mock({ relations })
let title: string | null = null
let updatedAt = new Date(0)
const published: unknown[] = []
const db = {
  update: (table: Parameters<typeof built.update>[0]) => ({
    set: (value: { title: string }) => ({
      where: (where: SQL) => ({
        returning: () =>
          Effect.sync(() => {
            const { params, sql } = built
              .update(table)
              .set(value)
              .where(where)
              .toSQL()
            const claims = sql.includes('is null')
            if (
              claims
                ? title !== null
                : params.at(-1) !== updatedAt.toISOString()
            ) {
              return []
            }
            ;({ title } = value)
            updatedAt = new Date(updatedAt.getTime() + 1)
            return [{ title, updatedAt }]
          }),
      }),
    }),
  }),
}
const chatEvents = {
  publish: (_userId: string, event: { value: unknown }) =>
    Effect.sync(() => published.push(event.value)),
}
let named = Effect.succeed(Option.some('Duplicate orders'))
const answer = mock(() => named)
const payer = { answer }

const store = (
  text: string,
  paying: Effect.Effect<unknown, unknown> = Effect.succeed(payer)
) =>
  storeTitle({ chatEvents, db } as never, {
    chatId: 'chat',
    messages: [{ id: 'u', parts: [{ text, type: 'text' }], role: 'user' }],
    payer: paying as never,
    userId: 'user',
  })

beforeEach(() => {
  title = null
  published.length = 0
  named = Effect.succeed(Option.some('Duplicate orders'))
  answer.mockClear()
})

test('turns racing to name a new chat pay for one title', async () => {
  await Effect.runPromise(
    Effect.all([store('find duplicates'), store('find duplicates')], {
      concurrency: 'unbounded',
    })
  )
  expect(answer).toHaveBeenCalledTimes(1)
  expect(title).toBe('Duplicate orders')
  expect(published).toMatchObject([
    { title: 'Find duplicates' },
    { title: 'Duplicate orders' },
  ])
})

test('a chat no one pays for keeps the free title', async () => {
  await Effect.runPromise(store('find duplicates', Effect.succeed(null)))
  expect(title).toBe('Find duplicates')
})

test('a chat whose title call fails keeps the free title', async () => {
  named = Effect.fail(new Error('provider down')) as never
  await Effect.runPromise(store('count orders'))
  expect(title).toBe('Count orders')
  expect(published).toHaveLength(1)
})

test('a payer that cannot be read still leaves the free title', async () => {
  await Effect.runPromise(store('sum orders', Effect.fail(new Error('db'))))
  expect(title).toBe('Sum orders')
})

test('the free title never holds part of a secret cut before it was redacted', async () => {
  await Effect.runPromise(
    store(
      'postgres://admin:Sup3rS3cretPassw0rd@db.example.com/orders',
      Effect.succeed(null)
    )
  )
  expect(title).not.toContain('Sup3r')
})

test('a chat the user renamed while its title was generated keeps their name', async () => {
  named = Effect.sync(() => {
    title = 'Mine'
    updatedAt = new Date(updatedAt.getTime() + 1)
    return Option.some('Duplicate orders')
  })
  await Effect.runPromise(store('find duplicates'))
  expect(title).toBe('Mine')
})
