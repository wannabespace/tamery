import { expect, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'

import {
  checkCondition,
  conditionValues,
  describeCondition,
  getValueKind,
  operatorsFor,
  toActiveFilters,
} from './conditions'

test('classifies engine types', () => {
  expect(getValueKind('integer')).toBe('number')
  expect(getValueKind('Nullable(Int64)')).toBe('number')
  expect(getValueKind('interval')).toBe('time')
  expect(getValueKind('timestamp with time zone')).toBe('time')
  expect(getValueKind('Array(Int32)')).toBe('json')
  expect(getValueKind('integer[]')).toBe('json')
  expect(getValueKind('jsonb')).toBe('json')
  expect(getValueKind('boolean')).toBe('boolean')
  expect(getValueKind('tinyint(1)')).toBe('number')
  expect(getValueKind('bytea')).toBe('binary')
  expect(getValueKind('character varying(255)')).toBe('text')
  expect(getValueKind('')).toBe('text')
})

test('offers only operators that fit the type', () => {
  expect(operatorsFor('bytea')).toEqual(['isNull', 'isNotNull'])
  expect(operatorsFor('text')).toContain('startsWith')
  expect(operatorsFor('bigint')).not.toContain('contains')
})

test('validates input', () => {
  expect(
    checkCondition('integer', { operator: 'gt', values: ['1e3'] })
  ).toBeNull()
  expect(checkCondition('integer', { operator: 'gt', values: ['ten'] })).toBe(
    'Enter a number.'
  )
  expect(
    checkCondition('date', { operator: 'between', values: ['2024-01-01', ''] })
  ).toBe('Enter a value.')
  expect(checkCondition('text', { operator: 'eq', values: [''] })).toBeNull()
  expect(checkCondition('text', { operator: 'in', values: [] })).toBe(
    'Enter at least one value.'
  )
  expect(checkCondition('text', { operator: 'isNull', values: [] })).toBeNull()
})

test('splits a list and trims values', () => {
  expect(conditionValues('in', [' a, ,b ,', ''])).toEqual(['a', 'b'])
  expect(conditionValues('between', [' 1 ', '2 '])).toEqual(['1', '2'])
  expect(conditionValues('isNull', ['x', 'y'])).toEqual([])
})

test('maps a condition onto the shared filter model per dialect', () => {
  const contains = {
    column: 'name',
    operator: 'contains' as const,
    values: ['a_b'],
  }
  expect(toActiveFilters(Dialect.Postgres, contains)[0]).toMatchObject({
    ref: { operator: 'ilike' },
    values: ['%a\\_b%'],
  })
  expect(toActiveFilters(Dialect.SQLite, contains)[0]).toMatchObject({
    ref: { operator: 'like' },
    values: ['%a_b%'],
  })
  expect(
    toActiveFilters(Dialect.MySQL, {
      column: 'n',
      operator: 'between',
      values: ['1', '5'],
    }).map(({ ref, values }) => [ref.operator, values])
  ).toEqual([
    ['gte', ['1']],
    ['lte', ['5']],
  ])
})

test('describes a condition for its token', () => {
  expect(
    describeCondition({ column: 'id', operator: 'gt', values: ['5'] })
  ).toBe('id > 5')
  expect(
    describeCondition({ column: 'n', operator: 'between', values: ['1', '5'] })
  ).toBe('n 1–5')
  expect(
    describeCondition({ column: 'n', operator: 'isNull', values: [] })
  ).toBe('n is null')
  expect(describeCondition({ column: 'n', operator: 'eq', values: [''] })).toBe(
    "n = ''"
  )
})
