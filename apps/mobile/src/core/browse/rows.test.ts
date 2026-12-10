import { expect, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'

import type { Page, TableShape } from './rows'
import {
  flattenRows,
  getNextPageParam,
  getPageStatement,
  getShapeStatement,
  isCapped,
  rowCeiling,
  toTableShape,
} from './rows'

const relation = { kind: 'table' as const, name: 'orders', schema: 'public' }
const keyed: TableShape = {
  columns: [
    { name: 'id', type: 'integer' },
    { name: 'note', type: 'text' },
  ],
  key: ['id'],
}

const page = (ids: number[], hasMore = true): Page => ({
  columns: ['id', 'note'],
  hasMore,
  rows: ids.map((id) => [id, `n${id}`]),
})

test('binds the relation in the shape statement', () => {
  const { query, values } = getShapeStatement(Dialect.Postgres, relation)
  expect(query).toContain('quote_ident($1)')
  expect(values).toEqual(['public', 'orders'])
})

test('reads the key in key order', () => {
  expect(
    toTableShape([
      ['b', 'int', 2],
      ['note', 'text', 0],
      ['a', 'int', 1],
    ]).key
  ).toEqual(['a', 'b'])
})

test('orders by the key and binds every filter value', () => {
  const { query, values } = getPageStatement(Dialect.Postgres, {
    conditions: [{ column: 'note', operator: 'contains', values: ["50%'"] }],
    param: { offset: 0 },
    relation,
    shape: keyed,
    sort: null,
  })
  expect(query).toBe(
    'select * from "public"."orders" where ("note")::text ilike $1 order by "id" asc limit $2 offset $3'
  )
  expect(values).toEqual(["%50\\%'%", 101, 0])
})

test('continues after the last key, keeping the sort direction', () => {
  const { query, values } = getPageStatement(Dialect.MySQL, {
    conditions: [],
    param: { after: [42] },
    relation,
    shape: keyed,
    sort: { column: 'id', direction: 'DESC' },
  })
  expect(query).toBe(
    'select * from `public`.`orders` where `id` < ? order by `id` desc limit ? offset ?'
  )
  expect(values).toEqual([42, 101, 0])
})

test('expands a composite key into a row comparison', () => {
  const { query } = getPageStatement(Dialect.SQLite, {
    conditions: [],
    param: { after: [1, 'x'] },
    relation,
    shape: { columns: [], key: ['a', 'b'] },
    sort: null,
  })
  expect(query).toContain('where ("a" > ? or ("a" = ? and "b" > ?))')
})

test('inlines ClickHouse values through its own binding', () => {
  const { query, values } = getPageStatement(Dialect.ClickHouse, {
    conditions: [{ column: 'id', operator: 'between', values: ['1', '9'] }],
    param: { offset: 200 },
    relation,
    shape: { columns: [{ name: 'id', type: 'UInt64' }], key: [] },
    sort: null,
  })
  expect(values).toEqual([])
  expect(query).toContain('limit 101 offset 200')
})

test('pages by key, by offset when sorted elsewhere, and stops at the end', () => {
  expect(getNextPageParam(keyed, null, [page([1, 2])])).toEqual({ after: [2] })
  expect(
    getNextPageParam(keyed, { column: 'note', direction: 'ASC' }, [
      page([1, 2]),
    ])
  ).toEqual({ offset: 2 })
  expect(getNextPageParam(keyed, null, [page([1], false)])).toBeUndefined()
})

test('falls back to offsets when a key value cannot round-trip', () => {
  const dated: Page = { columns: ['id'], hasMore: true, rows: [[new Date()]] }
  expect(getNextPageParam(keyed, null, [dated])).toEqual({ offset: 1 })
})

test('caps by rows and by cells', () => {
  expect(rowCeiling(10)).toBe(2000)
  expect(rowCeiling(1000)).toBe(200)
  expect(rowCeiling(5000)).toBe(100)
  const pages = Array.from({ length: 20 }, (_, index) =>
    page(Array.from({ length: 100 }, (__, row) => index * 100 + row))
  )
  expect(isCapped(pages)).toBe(true)
  expect(getNextPageParam(keyed, null, pages)).toBeUndefined()
})

test('drops a row an offset page repeats', () => {
  expect(flattenRows(keyed, [page([1, 2]), page([2, 3])]).rows).toEqual([
    [1, 'n1'],
    [2, 'n2'],
    [3, 'n3'],
  ])
})
