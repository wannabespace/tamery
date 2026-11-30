import { expect, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { sql } from 'kysely'

import { coldDialect } from '../../queries/kysely'
import { prepareQuery } from './prepare-query'

const db = coldDialect(Dialect.ClickHouse).$extendTables<
  Record<string, Record<string, unknown>>
>()

const update = (value: unknown) =>
  prepareQuery(
    db
      .withSchema('default')
      .updateTable('events')
      .set({ value })
      .where('id', '=', 1)
      .compile()
  )

test('an ISO timestamp stays a string literal', () => {
  expect(update('2024-02-29T13:45:10Z')).toBe(
    "alter table `default`.`events` update `value` = '2024-02-29T13:45:10Z' where `id` = 1 settings mutations_sync = 1"
  )
})

test('a select is not turned into a mutation', () => {
  expect(prepareQuery(db.selectFrom('events').selectAll().compile())).toBe(
    'select * from `events`'
  )
})

test('a question mark inside a literal is not a placeholder', () => {
  expect(
    prepareQuery(
      sql`select * from events where note = 'why?' and id = ${1}`.compile(db)
    )
  ).toBe("select * from events where note = 'why?' and id = 1")
})

test('a table name outside \\w is still turned into a mutation', () => {
  expect(
    prepareQuery(
      db
        .withSchema('my-db')
        .updateTable('events-2024')
        .set({ value: 1 })
        .where('id', '=', 2)
        .compile()
    )
  ).toBe(
    'alter table `my-db`.`events-2024` update `value` = 1 where `id` = 2 settings mutations_sync = 1'
  )
})

test('a delete is turned into a mutation', () => {
  expect(
    prepareQuery(
      db
        .withSchema('default')
        .deleteFrom('events')
        .where('id', '=', 3)
        .compile()
    )
  ).toBe(
    'alter table `default`.`events` delete where `id` = 3 settings mutations_sync = 1'
  )
})
