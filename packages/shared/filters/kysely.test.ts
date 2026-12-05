import { expect, test } from 'bun:test'

import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  sql as raw,
} from 'kysely'

import { unsupported } from '../utils/unsupported'
import { toKyselyFilter } from './kysely'
import { EQUAL_FILTER } from './list'

const ILIKE = { label: 'Ilike', operator: 'ilike', symbol: 'ILIKE' } as const
const NOT_LIKE = {
  label: 'Not like',
  operator: 'notLike',
  symbol: 'NOT LIKE',
} as const

const db = new Kysely<Record<string, Record<string, unknown>>>({
  dialect: {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (kysely) => new PostgresIntrospector(kysely),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  },
})

test('a filter through a foreign key matches keys of the referenced rows', () => {
  const { parameters, sql } = db
    .selectFrom('connections')
    .selectAll()
    .where((eb) =>
      toKyselyFilter(
        eb,
        [
          {
            column: 'user_id',
            ref: EQUAL_FILTER,
            values: ['ada@example.com'],
            via: {
              key: 'id',
              schema: 'public',
              table: 'users',
              target: 'email',
            },
          },
        ],
        'AND',
        { jsonText: unsupported('JSON paths'), placeholder: /\$\d+/u }
      )
    )
    .compile()

  expect(sql).toBe(
    'select * from "connections" where "user_id" in (select "id" from "public"."users" where "email" = $1)'
  )
  expect(parameters).toEqual(['ada@example.com'])
})

test('several values match any of them, or none of them for a negation', () => {
  const { parameters, sql } = db
    .selectFrom('customers')
    .selectAll()
    .where((eb) =>
      toKyselyFilter(
        eb,
        [
          { column: 'email', ref: ILIKE, values: ['a%', 'g%'] },
          { column: 'name', ref: NOT_LIKE, values: ['x%', 'y%'] },
        ],
        'AND',
        { jsonText: unsupported('JSON paths'), placeholder: /\$\d+/u }
      )
    )
    .compile()

  expect(sql).toBe(
    'select * from "customers" where (("email" ilike $1 or "email" ilike $2) and ("name" not like $3 and "name" not like $4))'
  )
  expect(parameters).toEqual(['a%', 'g%', 'x%', 'y%'])
})

test('a pattern filter casts its column to text, other operators compare it as is', () => {
  const { parameters, sql: compiled } = db
    .selectFrom('orders')
    .selectAll()
    .where((eb) =>
      toKyselyFilter(
        eb,
        [
          { column: 'status', ref: ILIKE, values: ['pa%'] },
          { column: 'qty', ref: EQUAL_FILTER, values: ['1'] },
        ],
        'AND',
        {
          asText: (subject) => raw`(${subject})::text`,
          jsonText: unsupported('JSON paths'),
          placeholder: /\$\d+/u,
        }
      )
    )
    .compile()

  expect(compiled).toBe(
    'select * from "orders" where (("status")::text ilike $1 and "qty" = $2)'
  )
  expect(parameters).toEqual(['pa%', '1'])
})
