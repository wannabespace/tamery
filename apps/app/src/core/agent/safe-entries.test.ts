import { expect, mock, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect, Exit } from 'effect'

import { getQueryLogsStore, logQuery } from '~/core/runtime/log'

const card = { name: 'Card', value: "4111'1111" }
const valuesCall = mock((_input: { names: string[] }) =>
  Promise.resolve([card])
)
const capture = mock()

mock.module('~/lib/orpc', () => ({
  apiClient: {},
  orpc: { account: { safeEntries: { values: { call: valuesCall } } } },
  orpcProxy: {},
}))
mock.module('~/lib/posthog', () => ({ posthog: { capture } }))

const { safeEntries } = await import('./safe-entries')

const statement = 'SELECT * FROM cards WHERE number = {{safe:Card}}'

test('only a statement naming an entry fetches values, and the event counts them', async () => {
  expect(await safeEntries.fetch('SELECT 1')).toEqual([])
  expect(valuesCall).not.toHaveBeenCalled()

  expect(await safeEntries.fetch(statement)).toEqual([card])
  expect(valuesCall).toHaveBeenCalledWith({ names: ['Card'] })
  expect(capture).toHaveBeenCalledWith('safe_entry_used', { entries: 1 })
})

test('the driver gets a quoted literal while the statement keeps its placeholder', () => {
  expect(safeEntries.fill(statement, Dialect.Postgres, [card])).toBe(
    "SELECT * FROM cards WHERE number = '4111''1111'"
  )
  expect(statement).toContain('{{safe:Card}}')
})

test('each dialect quotes the value its own way', () => {
  const entries = [{ name: 'Card', value: "a'b\\c" }]
  expect(safeEntries.fill('{{safe:Card}}', Dialect.Postgres, entries)).toBe(
    "'a''b\\c'"
  )
  expect(safeEntries.fill('{{safe:Card}}', Dialect.MySQL, entries)).toBe(
    "'a''b\\\\c'"
  )
  expect(safeEntries.fill('{{safe:Card}}', Dialect.MongoDB, entries)).toBe(
    '"a\'b\\\\c"'
  )
})

test('the query log never holds the value: statement, rows and failure show its name', () => {
  const params = safeEntries.withRedactedLog(
    {
      connectionString: 'postgres://localhost/db',
      dialect: Dialect.Postgres,
      log: (entry) => logQuery({ ...entry, resourceId: 'resource' }),
    },
    safeEntries.hidden(Dialect.Postgres, [card])
  )
  const filled = safeEntries.fill(statement, Dialect.Postgres, [card])

  params.log?.({ query: filled, values: [card.value] })(
    Exit.succeed({ duration: 1, result: [[card.value]] })
  )
  params.log?.({ query: filled })(
    Exit.fail(new Error(`invalid input: ${card.value}`))
  )

  const logs = getQueryLogsStore('resource').get()
  expect(JSON.stringify(logs)).not.toContain('1111')
  expect(
    logs.map(({ error, query, result, values }) => ({
      error,
      query,
      result,
      values,
    }))
  ).toEqual([
    {
      error: null,
      query: 'SELECT * FROM cards WHERE number = [safe:Card]',
      result: [['[safe:Card]']],
      values: ['[safe:Card]'],
    },
    {
      error: 'invalid input: [safe:Card]',
      query: 'SELECT * FROM cards WHERE number = [safe:Card]',
      result: null,
      values: [],
    },
  ])
})

test('a failure naming the value is rethrown with its name instead', async () => {
  const run = Effect.fail(
    new Error(`bad card ${card.value} near '4111''1111'`)
  ).pipe(
    Effect.mapError((failure) =>
      safeEntries.redactedError(
        failure,
        safeEntries.hidden(Dialect.Postgres, [card])
      )
    )
  )
  await expect(Effect.runPromise(run)).rejects.toThrow(
    'bad card [safe:Card] near [safe:Card]'
  )
})
