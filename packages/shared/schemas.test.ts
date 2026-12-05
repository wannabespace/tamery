import { expect, test } from 'bun:test'

import { Schema } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { z } from 'zod'

import { Uuid7 } from './schemas'

const millis = (id: string) =>
  Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16)

test('a generated id is a lowercase UUIDv7 of now that every id validator takes, sorting after the one before', () => {
  const before = Date.now()
  const ids = Array.from({ length: 10_000 }, () => SecureRandom.uuidV7Unsafe())
  const after = Date.now()

  expect(ids.every(Schema.is(Uuid7))).toBe(true)
  expect(ids.every((id) => z.uuid().safeParse(id).success)).toBe(true)
  expect(ids.every((id) => id === id.toLowerCase())).toBe(true)
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids.toSorted()).toEqual(ids)

  expect(
    ids.every((id) => millis(id) >= before && millis(id) <= after + 1)
  ).toBe(true)
})
