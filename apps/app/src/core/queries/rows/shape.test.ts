import { expect, test } from 'bun:test'

import { prepareQuery } from '@tamery/connection/dialects/clickhouse/prepare-query'
import { coldDialect } from '@tamery/connection/queries/kysely'
import { Dialect } from '@tamery/shared/enums/connection-type'

import {
  bindRow,
  bindValue,
  clickhouseWrite,
  fromMongodbDocument,
  matchesPrimaryKeys,
  mongodbDocument,
  rowIdentity,
  uniqueKeyOf,
} from './shape'

const clickhouse = coldDialect(Dialect.ClickHouse).$extendTables<
  Record<string, Record<string, unknown>>
>()

const postgres = coldDialect(Dialect.Postgres).$extendTables<
  Record<string, Record<string, unknown>>
>()

test('ClickHouse parses ISO text for a DateTime column only, in SET and WHERE', () => {
  const columns = [
    { id: 'at', type: "DateTime64(3, 'UTC')" },
    { id: 'note', type: 'String' },
  ]
  const iso = '2024-02-29T13:45:10.123Z'
  const query = clickhouse
    .updateTable('events')
    .set(bindRow(bindValue.clickhouse, columns, { note: iso }))
    .where((eb) =>
      matchesPrimaryKeys(eb, bindValue.clickhouse, columns, { at: iso })
    )

  expect(prepareQuery(query.compile())).toBe(
    `alter table \`events\` update \`note\` = '${iso}' where \`at\` = parseDateTime64BestEffort('${iso}', 3) settings mutations_sync = 1`
  )
})

test('a ClickHouse Float32 key matches as Float32, since it reads back rounded', () => {
  const columns = [{ id: 'ratio', type: 'Nullable(Float32)' }]
  const query = clickhouse
    .deleteFrom('events')
    .where((eb) =>
      matchesPrimaryKeys(eb, bindValue.clickhouse, columns, { ratio: 0.1 })
    )

  expect(prepareQuery(query.compile())).toBe(
    'alter table `events` delete where `ratio` = toFloat32(0.1) settings mutations_sync = 1'
  )
})

test('a json column binds json text, NULL as is and undefined as DEFAULT', () => {
  const columns = [{ id: 'tags', type: 'jsonb' }]
  const { parameters, sql } = postgres
    .updateTable('posts')
    .set(bindRow(bindValue.postgres, columns, { tags: ['a'] }))
    .set(bindRow(bindValue.postgres, [], { body: undefined, title: null }))
    .compile()

  expect(sql).toBe(
    'update "posts" set "tags" = $1, "body" = default, "title" = $2'
  )
  expect(parameters).toEqual(['["a"]', null])
})

test('a Postgres json[] column binds each element as json text, big integers exact', () => {
  const columns = [{ id: 'docs', type: 'jsonb[]' }]
  const { parameters } = postgres
    .updateTable('posts')
    .set(
      bindRow(bindValue.postgres, columns, {
        docs: [{ n: 9_007_199_254_740_993n }, null],
      })
    )
    .compile()

  expect(parameters).toEqual([['{"n":9007199254740993}', 'null']])
})

test('a ClickHouse write without format() runs again with JSONExtract', async () => {
  const columns = [{ id: 'tags', type: 'Map(String, UInt8)' }]
  const sent: string[] = []
  await clickhouseWrite((bind) => {
    const statement = prepareQuery(
      clickhouse
        .updateTable('events')
        .set(bindRow(bind, columns, { tags: { a: 1 } }))
        .where('id', '=', 1)
        .compile()
    )
    sent.push(statement)
    return statement.includes('format(')
      ? Promise.reject(new Error('Unknown table function format'))
      : Promise.resolve()
  })

  expect(sent.at(-1)).toBe(
    `alter table \`events\` update \`tags\` = CAST(JSONExtractKeysAndValues('{"v":{"a":1}}', 'v', 'UInt8'), 'Map(String, UInt8)') where \`id\` = 1 settings mutations_sync = 1`
  )
})

test('a row without a primary key is found by a NOT NULL unique key, else by every comparable column', () => {
  expect(
    rowIdentity(
      [
        { id: 'id', primaryKey: 'pk', type: 'integer' },
        { id: 'name', type: 'text' },
      ],
      Dialect.Postgres
    )
  ).toEqual({ columns: ['id'], unique: true })
  expect(
    rowIdentity(
      [
        { id: 'ts', primaryKey: 'pk', type: 'DateTime' },
        { id: 'name', type: 'String' },
      ],
      Dialect.ClickHouse
    )
  ).toEqual({ columns: ['ts', 'name'], unique: false })
  expect(
    rowIdentity(
      [
        { id: 'email', isNullable: false, type: 'text', unique: 'users_email' },
        { id: 'name', type: 'text' },
      ],
      Dialect.Postgres
    )
  ).toEqual({ columns: ['email'], unique: true })
  expect(
    rowIdentity(
      [
        { id: 'email', isNullable: true, type: 'text', unique: 'users_email' },
        { id: 'doc', type: 'json' },
        { id: 'at', type: 'point' },
        { id: 'tags', isArray: true, type: 'text' },
        { id: 'score', type: 'real' },
        { id: 'name', type: 'text' },
      ],
      Dialect.Postgres
    )
  ).toEqual({ columns: ['email', 'score', 'name'], unique: false })
  expect(
    rowIdentity(
      [
        { id: 'ratio', type: 'float' },
        { id: 'doc', type: 'json' },
        { id: 'price', type: 'double' },
        { id: 'name', type: 'varchar' },
      ],
      Dialect.MySQL
    )
  ).toEqual({ columns: ['price', 'name'], unique: false })
})

test('a column of two unique keys does not make the wider key a row identity on its own', () => {
  const constraints = [
    { column: 'email', name: 'users_email_key', type: 'unique' },
    { column: 'tenant_id', name: 'users_tenant_email_key', type: 'unique' },
    { column: 'email', name: 'users_tenant_email_key', type: 'unique' },
  ]
  expect(
    rowIdentity(
      ['tenant_id', 'email', 'name'].map((id) => ({
        id,
        isNullable: false,
        type: 'text',
        unique: uniqueKeyOf(constraints, id),
      })),
      Dialect.Postgres
    )
  ).toEqual({ columns: ['email'], unique: true })
})

test('a NULL in a row identity matches with IS NULL', () => {
  const query = postgres
    .deleteFrom('events')
    .where((eb) =>
      matchesPrimaryKeys(eb, bindValue.postgres, [], { name: null, id: 1 })
    )
    .compile()
  expect(query.sql).toBe(
    'delete from "events" where ("name" is null and "id" = $1)'
  )
})

test('a mixed _id column keeps BSON identity so a write matches the exact document', () => {
  const mixed = [{ id: '_id', type: 'mixed' }]
  const oid = { $oid: '6ad7b564729d8ccee1efdaed' }

  expect(fromMongodbDocument({ _id: oid }, mixed)).toStrictEqual({ _id: oid })
  expect(
    fromMongodbDocument({ _id: '6ad7b564729d8ccee1efdaed' }, mixed)
  ).toStrictEqual({ _id: '6ad7b564729d8ccee1efdaed' })

  expect(
    fromMongodbDocument({ _id: oid }, [{ id: '_id', type: 'objectId' }])
  ).toStrictEqual({ _id: '6ad7b564729d8ccee1efdaed' })

  expect(mongodbDocument(mixed, { _id: oid })).toStrictEqual({ _id: oid })
})
