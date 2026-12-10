import type { PhoneDialect } from '@tamery/shared/enums/connection-type'
import type {
  ActiveFilter,
  Filter,
  FilterOperator,
} from '@tamery/shared/filters'
import { FILTERS_LIST } from '@tamery/shared/filters'

export type ConditionOperator =
  | 'between'
  | 'contains'
  | 'eq'
  | 'gt'
  | 'in'
  | 'isNotNull'
  | 'isNull'
  | 'lt'
  | 'ne'
  | 'startsWith'

export interface Condition {
  column: string
  operator: ConditionOperator
  values: string[]
}

export type ValueKind =
  | 'binary'
  | 'boolean'
  | 'json'
  | 'number'
  | 'text'
  | 'time'

const VALUE_KINDS: [ValueKind, RegExp][] = [
  ['json', /json|\[\]$|^(?:nullable\()?(?:array|map|tuple|nested)\(/iu],
  ['binary', /blob|binary|bytea/iu],
  ['boolean', /^(?:nullable\()?bool/iu],
  ['time', /date|time|interval|year/iu],
  ['number', /int|numeric|decimal|real|double|float|money|serial|number/iu],
]

export const getValueKind = (type: string): ValueKind =>
  VALUE_KINDS.find(([, pattern]) => pattern.test(type))?.[0] ?? 'text'

const OPERATORS_BY_KIND: Record<ValueKind, ConditionOperator[]> = {
  binary: ['isNull', 'isNotNull'],
  boolean: ['eq', 'ne', 'isNull', 'isNotNull'],
  json: ['contains', 'isNull', 'isNotNull'],
  number: ['eq', 'ne', 'gt', 'lt', 'between', 'in', 'isNull', 'isNotNull'],
  text: ['eq', 'ne', 'contains', 'startsWith', 'in', 'isNull', 'isNotNull'],
  time: ['eq', 'ne', 'gt', 'lt', 'between', 'isNull', 'isNotNull'],
}

export const operatorsFor = (type: string) =>
  OPERATORS_BY_KIND[getValueKind(type)]

export const OPERATOR_LABELS: Record<ConditionOperator, string> = {
  between: 'Between',
  contains: 'Contains',
  eq: 'Equals',
  gt: 'Greater than',
  in: 'In list',
  isNotNull: 'Is not null',
  isNull: 'Is null',
  lt: 'Less than',
  ne: 'Not equal',
  startsWith: 'Starts with',
}

export const valueCount = (operator: ConditionOperator) => {
  if (operator === 'isNull' || operator === 'isNotNull') {
    return 0
  }
  return operator === 'between' ? 2 : 1
}

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/iu

export const splitList = (text: string) =>
  text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')

export const conditionValues = (
  operator: ConditionOperator,
  inputs: string[]
) =>
  operator === 'in'
    ? splitList(inputs[0] ?? '')
    : inputs.slice(0, valueCount(operator)).map((input) => input.trim())

export const checkCondition = (
  type: string,
  { operator, values }: Omit<Condition, 'column'>
) => {
  const count = valueCount(operator)
  if (count === 0) {
    return null
  }
  const kind = getValueKind(type)
  const equality = operator === 'eq' || operator === 'ne'
  if (
    values.length < count ||
    (values.some((value) => value === '') && !(equality && kind === 'text'))
  ) {
    return operator === 'in' ? 'Enter at least one value.' : 'Enter a value.'
  }
  if (kind === 'number' && values.some((value) => !NUMBER.test(value))) {
    return 'Enter a number.'
  }
  return null
}

// WARN(sync): `ilike` mirrors the `ilike` flag in apps/app/src/core/catalog/capabilities.ts; SQLite's LIKE has no escape character unless a statement names one.
const PATTERNS: Record<PhoneDialect, { escapes: boolean; ilike: boolean }> = {
  clickhouse: { escapes: true, ilike: true },
  mysql: { escapes: true, ilike: false },
  postgres: { escapes: true, ilike: true },
  sqlite: { escapes: false, ilike: false },
}

export const filterRef = (operator: FilterOperator) =>
  FILTERS_LIST.find((filter) => filter.operator === operator) as Filter

const filter = (
  column: string,
  operator: FilterOperator,
  values: unknown[]
): ActiveFilter => ({ column, ref: filterRef(operator), values })

export const toActiveFilters = (
  dialect: PhoneDialect,
  { column, operator, values }: Condition
): ActiveFilter[] => {
  const { escapes, ilike } = PATTERNS[dialect]
  const literal = (value: string) =>
    escapes ? value.replaceAll(/[\\%_]/gu, (match) => `\\${match}`) : value
  const pattern = ilike ? 'ilike' : 'like'
  const [first = '', second = ''] = values
  switch (operator) {
    case 'between': {
      return [filter(column, 'gte', [first]), filter(column, 'lte', [second])]
    }
    case 'contains': {
      return [filter(column, pattern, [`%${literal(first)}%`])]
    }
    case 'startsWith': {
      return [filter(column, pattern, [`${literal(first)}%`])]
    }
    default: {
      return [filter(column, operator, values)]
    }
  }
}

const SYMBOLS: Partial<Record<ConditionOperator, string>> = {
  eq: '=',
  gt: '>',
  lt: '<',
  ne: '≠',
}

export const describeCondition = ({ column, operator, values }: Condition) => {
  const symbol = SYMBOLS[operator]
  if (symbol) {
    return `${column} ${symbol} ${values[0] === '' ? "''" : values[0]}`
  }
  if (operator === 'between') {
    return `${column} ${values[0]}–${values[1]}`
  }
  if (operator === 'in') {
    return `${column} in ${values.join(', ')}`
  }
  const label = OPERATOR_LABELS[operator].toLowerCase()
  return valueCount(operator) === 0
    ? `${column} ${label}`
    : `${column} ${label} ${values[0]}`
}
