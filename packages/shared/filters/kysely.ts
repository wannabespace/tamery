import type { Expression, ExpressionBuilder } from 'kysely'
import { isExpression, sql } from 'kysely'

import type { ActiveFilter, FilterOperator, JsonPath } from './types'

export const SQL_OPERATORS: Record<Exclude<FilterOperator, 'sql'>, string> = {
  eq: '=',
  gt: '>',
  gte: '>=',
  ilike: 'ilike',
  in: 'in',
  isNotNull: 'is not null',
  isNull: 'is null',
  like: 'like',
  lt: '<',
  lte: '<=',
  ne: '!=',
  notIn: 'not in',
  notLike: 'not like',
}

export const NONE_OF_OPERATORS = new Set<FilterOperator>(['ne', 'notLike'])

const PATTERN_OPERATORS = new Set<FilterOperator>(['ilike', 'like', 'notLike'])

export type FilterValueBinding = (column: string, value: unknown) => unknown

export interface FilterSpelling {
  bind?: FilterValueBinding
  jsonText: (column: string, path: JsonPath) => Expression<unknown>
  placeholder: RegExp
  /** WARN(engine): Postgres, DuckDB and ClickHouse refuse LIKE on a non-text column (enum, number, date), so the column is cast first. */
  asText?: (subject: Expression<unknown>) => Expression<unknown>
}

const unbound: FilterValueBinding = (_, value) => value

const predicate = (
  column: string,
  { path, ref, values }: ActiveFilter,
  { asText, bind = unbound, jsonText, placeholder }: FilterSpelling
) => {
  if (ref.operator === 'sql') {
    const condition = String(values[0])
    const token = placeholder.exec(condition)?.[0]
    if (token) {
      throw new Error(
        `A SQL filter cannot contain ${token}, which this database reads as a bound value. Write the value itself.`
      )
    }
    return sql`(${sql.raw(condition)})`
  }
  const raw = path ? jsonText(column, path) : sql.id(column)
  const subject =
    asText && PATTERN_OPERATORS.has(ref.operator) ? asText(raw) : raw
  const comparison = sql`${subject} ${sql.raw(SQL_OPERATORS[ref.operator])}`
  if (ref.hasValue === false) {
    return comparison
  }
  const valueOf = (value: unknown) => {
    const bound = path ? value : bind(column, value)
    return isExpression(bound) ? bound : sql.val(bound)
  }
  if (ref.isArray) {
    return sql`${comparison} (${sql.join(values.map((item) => valueOf(String(item).trim())))})`
  }
  const compared = sql.join(
    values.map((value) => sql`${comparison} ${valueOf(value)}`),
    sql.raw(NONE_OF_OPERATORS.has(ref.operator) ? ' and ' : ' or ')
  )
  return values.length > 1 ? sql`(${compared})` : compared
}

// oxlint-disable-next-line ts/no-explicit-any
export const toKyselyFilter = <E extends ExpressionBuilder<any, any>>(
  eb: E,
  filters: ActiveFilter[],
  concatOperator: 'AND' | 'OR',
  spelling: FilterSpelling
) =>
  (concatOperator === 'AND' ? eb.and : eb.or)(
    filters.map(({ via, ...filter }) =>
      via
        ? sql`${sql.id(filter.column)} in (select ${sql.id(via.key)} from ${sql.id(via.schema, via.table)} where ${predicate(via.target, filter, { ...spelling, bind: unbound })})`
        : predicate(filter.column, filter, spelling)
    )
  )
