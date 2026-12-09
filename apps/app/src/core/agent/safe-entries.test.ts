import { expect, mock, test } from 'bun:test'

import { ConstraintViolation } from '@tamery/connection/errors/errors'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { Data, Effect, Exit, Layer, Redacted } from 'effect'

import { getQueryLogsStore, logQuery } from '~/core/runtime/log'

const card = { name: 'Card', value: "4111'1111" }
const valuesCall = mock((_input: { names: string[] }) =>
  Promise.resolve([card])
)
const capture = mock()

mock.module('~/core/analytics/posthog', () => ({ posthog: { capture } }))

mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))
const { ApiClient } = await import('~/core/api/api')
const { safeEntries } = await import('./safe-entries')
const api = Layer.succeed(ApiClient, {
  GetSafeEntryValues: (input: { names: string[] }) =>
    Effect.promise(() => valuesCall(input)),
} as never)
const { SAFE_RUN_FAILED, safeRuns } = await import('./safe-runs')

const statement = 'SELECT * FROM cards WHERE number = {{safe:Card}}'

test('only a statement naming an entry fetches values, and the event counts them', async () => {
  expect(
    await Effect.runPromise(
      safeEntries.fetch('SELECT 1').pipe(Effect.provide(api))
    )
  ).toEqual([])
  expect(valuesCall).not.toHaveBeenCalled()

  expect(
    await Effect.runPromise(
      safeEntries.fetch(statement).pipe(Effect.provide(api))
    )
  ).toEqual([card])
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

test('a failure keeps its class and fields with the value hidden', () => {
  const hidden = safeEntries.hidden(Dialect.Postgres, [card])
  const violation = safeEntries.redactedError(
    new ConstraintViolation({
      cause: Redacted.make(card.value),
      clientCode: null,
      code: null,
      constraint: 'cards_number_key',
      dialect: Dialect.Postgres,
      kind: 'unique',
      message: `Key (number)=(${card.value}) already exists`,
      sqlState: '23505',
      table: 'cards',
    }),
    hidden
  )
  expect(violation).toBeInstanceOf(ConstraintViolation)
  expect(violation).toMatchObject({
    _tag: 'ConstraintViolation',
    kind: 'unique',
    message: 'Key (number)=([safe:Card]) already exists',
  })

  class NeedsSecrets extends Data.TaggedError('NeedsSecrets')<{
    data: { connectionId: string; fields: string[] }
    message: string
  }> {}
  const asked = safeEntries.redactedError(
    new NeedsSecrets({
      data: { connectionId: 'c', fields: [card.value] },
      message: `needs ${card.value}`,
    }),
    hidden
  )
  expect(asked).toBeInstanceOf(NeedsSecrets)
  expect(asked).toMatchObject({
    _tag: 'NeedsSecrets',
    data: { connectionId: 'c', fields: ['[safe:Card]'] },
    message: 'needs [safe:Card]',
  })
})

test('a placeholder inside a string or a comment is caught, a whole one is not', () => {
  const inText = (text: string) => safeEntries.inText(text, Dialect.Postgres)
  expect(inText("UPDATE t SET auth = 'Bearer ' || {{safe:Token}}")).toBe(false)
  expect(inText("UPDATE t SET auth = '{{safe:Token}}'")).toBe(false)
  expect(inText("UPDATE t SET auth = 'Bearer {{safe:Token}}'")).toBe(true)
  expect(inText('UPDATE t SET a = 1 -- {{safe:Token}}')).toBe(true)
  expect(inText('UPDATE t SET a = $$x {{safe:Token}}$$')).toBe(true)
  expect(
    safeEntries.inText(
      "db.t.insertOne({ a: 'x {{safe:Token}}' })",
      Dialect.MongoDB
    )
  ).toBe(false)
})

test('the chat gets row counts and columns, the card keeps the rows', () => {
  const target = { connectionId: 'c', resource: null, statement }
  const sets = [
    {
      affectedRows: null,
      columns: ['b64'],
      rows: [['NDExMQ=='], ['eA==']],
      truncated: false,
    },
  ]
  expect(safeRuns.withhold(target, sets)).toEqual([
    { affectedRows: null, columns: ['b64'], rows: [[], []], truncated: false },
  ])
  expect(safeRuns.shown(target)).toEqual(sets)
  expect(safeRuns.shown({ ...target, resource: 'other' })).toBeUndefined()
})

test('a failed run tells the chat nothing of its error, the card keeps it', () => {
  const target = { connectionId: 'c', resource: null, statement }
  const reversed = [...card.value].toReversed().join('')
  const failure = safeRuns.failed(
    target,
    new ConstraintViolation({
      cause: Redacted.make(reversed),
      clientCode: null,
      code: null,
      constraint: null,
      dialect: Dialect.Postgres,
      kind: 'unique',
      message: `invalid input syntax for type integer: "${reversed}"`,
      sqlState: '22P02',
      table: null,
    }),
    safeEntries.hidden(Dialect.Postgres, [card])
  )
  expect(failure).toBeInstanceOf(ConstraintViolation)
  expect(failure.message).toBe(SAFE_RUN_FAILED)
  expect(JSON.stringify(failure)).not.toContain(reversed)
  expect(safeRuns.shownError(target, SAFE_RUN_FAILED)).toContain(reversed)
  expect(safeRuns.shown(target)).toBeUndefined()
})
