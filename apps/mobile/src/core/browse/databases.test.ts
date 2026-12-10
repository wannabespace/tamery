import { expect, test } from 'bun:test'

import { getDatabaseChoices } from './databases'

test('a nameless resource without a default database is labelled Default but sends no name', () => {
  expect(getDatabaseChoices([{ name: null }, { name: 'shop' }], null)).toEqual([
    { label: 'Default', name: null },
    { label: 'shop', name: 'shop' },
  ])
})

test("a nameless resource is the connection string's default database, listed once", () => {
  expect(
    getDatabaseChoices([{ name: null }, { name: 'shop' }], 'shop')
  ).toEqual([{ label: 'shop', name: 'shop' }])
})
