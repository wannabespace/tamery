import { expect, test } from 'bun:test'

import type { Array as Arr } from 'effect'

import {
  collapseTrigger,
  getExpanded,
  isCollapseKey,
  replaceText,
  resourceTriggerAt,
} from './mention-trigger'

const connections = [
  { name: 'tamery-db-1', resources: ['tamery', 'tamery_test'] },
  { name: 'My prod', resources: ['orders', 'quarterly sales'] },
]

const at = (text: string, caret = text.length, labels: string[] = []) =>
  resourceTriggerAt(text, caret, connections, labels)

test('text after the slash searches the databases of that connection', () => {
  expect(at('compare @tamery-db-1/ta')).toStrictEqual({
    connection: 'tamery-db-1',
    query: 'ta',
    start: 8,
  })
})

test('a connection name with a space lists its databases', () => {
  expect(at('@My prod/')?.query).toBe('')
})

test('a space after the database closes the list', () => {
  expect(at('@tamery-db-1/tamery_test ')).toBeNull()
})

test('a connection name inside a longer word lists nothing', () => {
  expect(at('ops@tamery-db-1/ta')).toBeNull()
})

test('only the text before the caret searches', () => {
  expect(at('@tamery-db-1/tamery', 15)?.query).toBe('ta')
})

test('the connection name matches in any case', () => {
  expect(at('@my PROD/or')?.connection).toBe('My prod')
})

test('a database name with a space keeps the list open', () => {
  expect(at('@My prod/quarterly sa')?.query).toBe('quarterly sa')
  expect(at('@My prod/orders x')).toBeNull()
})

test('a finished mention under the caret lists nothing', () => {
  const labels = ['@My prod/orders']
  expect(at('compare @My prod/orders', undefined, labels)).toBeNull()
  expect(at('@My prod/orders tomorrow', 12, labels)).toBeNull()
  expect(at('@My prod/orders_', undefined, labels)?.query).toBe('orders_')
})

const winner = (list: string[]) =>
  resourceTriggerAt(
    '@analytics/prod/db',
    18,
    list.map((name) => ({ name, resources: ['db'] })),
    []
  )?.connection

test('the longest connection name wins whatever the order', () => {
  expect(winner(['analytics', 'analytics/prod'])).toBe('analytics/prod')
  expect(winner(['analytics/prod', 'analytics'])).toBe('analytics/prod')
  expect(
    resourceTriggerAt(
      '@hello @world/db',
      16,
      [
        { name: 'world', resources: ['db'] },
        { name: 'hello @world', resources: ['db'] },
      ],
      []
    )?.connection
  ).toBe('hello @world')
})

const groups: Arr.NonEmptyReadonlyArray<{
  connectionId: string
  name: string
}>[] = [
  [{ connectionId: 'a', name: 'prod' }],
  [{ connectionId: 'b', name: 'prod' }],
]
const expandedIds = (connection: string, expandedId: string | null) =>
  getExpanded(
    groups,
    { connection, query: '', start: 0 },
    expandedId
  )?.groups.map(([row]) => row.connectionId)

test('expanding a row lists only that connection when two share its name', () => {
  expect(expandedIds('prod', 'b')).toStrictEqual(['b'])
  expect(expandedIds('Prod', null)).toStrictEqual(['a', 'b'])
  expect(getExpanded(groups, null, 'b')).toBeNull()
})

test('expanding replaces the typed text with the connection', () => {
  expect(replaceText('ask @pro', 4, 8, '@prod/')).toStrictEqual({
    caret: 10,
    text: 'ask @prod/',
  })
})

test('Back drops only the connection and keeps the typed search', () => {
  const text = 'check @db/tam tomorrow'
  const trigger = resourceTriggerAt(
    text,
    10,
    [{ name: 'db', resources: [] }],
    []
  )
  expect(trigger).not.toBeNull()
  expect(trigger && collapseTrigger(text, 10, trigger)).toStrictEqual({
    caret: 7,
    text: 'check @tam tomorrow',
  })
})

test('Left collapses only an empty search, Escape never does', () => {
  const trigger = { connection: 'db', query: '', start: 0 }
  expect(isCollapseKey('ArrowLeft', '@db/', 4, trigger)).toBe(true)
  expect(isCollapseKey('ArrowLeft', '@db/tam', 4, trigger)).toBe(false)
  expect(isCollapseKey('Escape', '@db/', 4, trigger)).toBe(false)
})
