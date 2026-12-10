import { expect, test } from 'bun:test'

import { Effect, Redacted } from 'effect'

import type { ConnectionString } from './local-strings'
import { makeLocalStrings } from './local-strings'

const at = (seconds: number) => new Date(seconds * 1000)

const setup = (
  answers: (
    | { status: 'unchanged' | 'not-found' }
    | { connectionString: string; status: 'modified'; updatedAt: Date }
  )[]
) => {
  const records = new Map<string, ConnectionString>()
  const asked: { id: string; version?: Date }[] = []
  const changed: string[] = []
  const hooks: { beforeAnswer: (() => void) | null } = { beforeAnswer: null }
  const strings = makeLocalStrings({
    decrypt: (encrypted) => Effect.succeed(Redacted.make(encrypted.slice(4))),
    encrypt: (connectionString) =>
      Effect.succeed(`enc:${Redacted.value(connectionString)}`),
    onChanged: (id) => changed.push(id),
    resolve: (payload) =>
      Effect.sync(() => {
        asked.push(payload)
        hooks.beforeAnswer?.()
        return answers.shift() ?? { status: 'unchanged' as const }
      }),
    store: () => ({
      get: (id) => records.get(id),
      has: (id) => records.has(id),
      insert: (record) => records.set(record.connectionId, record),
      update: (id, change) => {
        const draft = { ...records.get(id) } as ConnectionString
        change(draft)
        records.set(id, draft)
      },
    }),
  })
  const save = (connectionString: string, updatedAt: Date) =>
    Effect.runPromise(
      Effect.map(
        strings.prepareWrite({
          connectionId: 'c',
          connectionString: Redacted.make(connectionString),
          updatedAt,
        }),
        ({ write }) => write()
      )
    )
  return {
    asked,
    changed,
    onAnswer: (run: (() => void) | null) => {
      hooks.beforeAnswer = run
    },
    records,
    resolve: (updatedAt: Date, isPasswordExists = true) =>
      Effect.runPromise(
        strings.resolve({ id: 'c', isPasswordExists, updatedAt })
      ),
    save,
    strings,
  }
}

test('a stamp equal to the local copy never asks the server', async () => {
  const local = setup([])
  await local.save('postgresql://u:p@db.example.com/app', at(1))
  await local.resolve(at(1))
  expect(local.asked).toEqual([])
})

test('a newer server string keeps the password only this device has', async () => {
  const local = setup([
    {
      connectionString: 'postgresql://u:@db.example.com/other',
      status: 'modified',
      updatedAt: at(2),
    },
  ])
  await local.save('postgresql://u:secret@db.example.com/app', at(1))
  await local.resolve(at(2))
  expect(local.asked).toEqual([{ id: 'c', version: at(1) }])
  expect(local.records.get('c')?.encrypted).toBe(
    'enc:postgresql://u:secret@db.example.com/other'
  )
  expect(local.records.get('c')?.updatedAt).toEqual(at(2))
  expect(local.changed).toEqual(['c', 'c'])
})

test('a local write during the request makes it ask again instead of overwriting', async () => {
  const local = setup([
    {
      connectionString: 'postgresql://u:p@old.example.com/app',
      status: 'modified',
      updatedAt: at(2),
    },
    { status: 'unchanged' },
  ])
  await local.save('postgresql://u:p@db.example.com/app', at(1))
  local.onAnswer(() => {
    local.onAnswer(null)
    void local.save('postgresql://u:p@edited.example.com/app', at(3))
  })
  await local.resolve(at(2))
  expect(local.asked).toHaveLength(2)
  expect(local.records.get('c')?.encrypted).toBe(
    'enc:postgresql://u:p@edited.example.com/app'
  )
})

test('without a local copy decrypt asks the server and fails when it has none', async () => {
  const local = setup([
    {
      connectionString: 'postgresql://u:p@db.example.com/app',
      status: 'modified',
      updatedAt: at(1),
    },
    { status: 'not-found' },
  ])
  const found = await Effect.runPromise(local.strings.decrypt('c'))
  expect(Redacted.value(found)).toBe('postgresql://u:p@db.example.com/app')
  expect(local.records.size).toBe(0)
  const exit = await Effect.runPromiseExit(local.strings.decrypt('c'))
  expect(String(exit)).toContain('ConnectionStringNotFound')
})
