import { expect, test } from 'bun:test'

import { resourceTriggerAt } from './mention-trigger'

const at = (text: string, caret = text.length) =>
  resourceTriggerAt(text, caret, ['tamery-db-1', 'My prod'])

test('text after the slash searches the databases of that connection', () => {
  expect(at('compare @tamery-db-1/ta')).toStrictEqual({
    char: '@',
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
