import { expect, test } from 'bun:test'

import * as schema from '@tamery/db/schema'
import { getColumnTable, getTableColumns, getTableName, is } from 'drizzle-orm'
import type { Column } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'

import { ENCRYPTION_SECRET_COLUMNS } from './encryption-secret'
import { USER_KEY_SECRET_COLUMNS } from './user-key-secret'

const columnName = (column: Column) =>
  `${getTableName(getColumnTable(column))}.${column.name}`

test('every encrypted column rotates with its secret', () => {
  const encrypted = Object.values(schema)
    .filter((value) => is(value, PgTable))
    .flatMap((table) => Object.values(getTableColumns(table)))
    .filter(({ columnType }) => columnType === 'PgCustomColumn')
    .map(columnName)
  const rotated = [
    ...ENCRYPTION_SECRET_COLUMNS,
    ...USER_KEY_SECRET_COLUMNS,
  ].map(({ cipher }) => columnName(cipher))
  expect(rotated.toSorted()).toEqual(encrypted.toSorted())
})
