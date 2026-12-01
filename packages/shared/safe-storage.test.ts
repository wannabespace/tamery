import { expect, test } from 'bun:test'

import { safeStorage } from './safe-storage'

const card = { name: 'Card', value: '4111111111111111' }
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`

test('names lists each entry a statement uses once', () => {
  expect(
    safeStorage.names(
      "SELECT * FROM cards WHERE number = {{safe:Card}} OR number = '{{safe:Card}}' OR pin = {{safe:My_PIN}}"
    )
  ).toEqual(['Card', 'My_PIN'])
  expect(safeStorage.names('SELECT 1')).toEqual([])
})

test('fill puts each value in as a literal, quoted placeholder included', () => {
  const entries = [card, { name: 'Note', value: "it's" }]
  expect(
    safeStorage.fill(
      "UPDATE t SET a = {{safe:Card}}, b = '{{safe:Note}}'",
      entries,
      quote
    )
  ).toBe("UPDATE t SET a = '4111111111111111', b = 'it''s'")
})

test('fill refuses a name with no entry', () => {
  expect(() => safeStorage.fill('SELECT {{safe:Gone}}', [], quote)).toThrow(
    'No safe storage entry is named "Gone"'
  )
})

test('redact replaces every value in text, numbers, keys and nested rows', () => {
  expect(
    safeStorage.redact(
      {
        errorText: 'invalid input: "4111111111111111"',
        output: [
          {
            columns: ['4111111111111111'],
            rows: [[4_111_111_111_111_111, 'card 4111111111111111', 7]],
          },
        ],
      },
      [card]
    )
  ).toEqual({
    errorText: 'invalid input: "[safe:Card]"',
    output: [
      {
        columns: ['[safe:Card]'],
        rows: [['[safe:Card]', 'card [safe:Card]', 7]],
      },
    ],
  })
})

test('redact replaces a longer value before a shorter one inside it', () => {
  expect(
    safeStorage.redact('4111111111111111', [
      { name: 'Prefix', value: '4111' },
      card,
    ])
  ).toBe('[safe:Card]')
})
