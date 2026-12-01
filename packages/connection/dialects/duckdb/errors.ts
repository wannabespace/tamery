import { objectEntries } from '@tamery/shared/utils'

import { getCategoryTable } from '../../errors/categories'
import type {
  DriverErrorCategory,
  DriverErrorClassification,
} from '../../errors/errors'
import type { DuckdbErrorCode } from './codes'
import { DUCKDB_ERROR_CODES } from './codes'

const CATEGORIES = getCategoryTable<DuckdbErrorCode>({
  AccessDenied: ['PERMISSION'],
  Cancelled: ['INTERRUPT'],
  Conflict: ['TRANSACTION'],
  ConnectionFailed: ['CONNECTION'],
  QuerySyntaxError: ['PARSER', 'SYNTAX'],
  ResourceLimit: ['OUT_OF_MEMORY'],
})

const CODES_BY_PREFIX = new Map<string, DuckdbErrorCode>(
  objectEntries(DUCKDB_ERROR_CODES).map(([code, prefix]) => [prefix, code])
)

// WARN(engine): DuckDB reports no code, only its exception type as a message prefix (`Catalog Error: …`), possibly after a wrapper's own text.
const TYPE_PREFIX = new RegExp(
  `(?:^|: )(?<prefix>${[...CODES_BY_PREFIX.keys()].map((prefix) => RegExp.escape(prefix)).join('|')}) Error: `,
  'u'
)

const MISSING_OBJECT = /does not exist/u

const CONSTRAINT_KINDS: [RegExp, DriverErrorCategory][] = [
  [/duplicate key/iu, { kind: 'unique', tag: 'ConstraintViolation' }],
  [/foreign key/iu, { kind: 'foreignKey', tag: 'ConstraintViolation' }],
  [/NOT NULL constraint/u, { kind: 'notNull', tag: 'ConstraintViolation' }],
  [/CHECK constraint/u, { kind: 'check', tag: 'ConstraintViolation' }],
]

const getCategory = (
  code: DuckdbErrorCode,
  message: string
): DriverErrorCategory | undefined => {
  if (code === 'CATALOG' && MISSING_OBJECT.test(message)) {
    return { tag: 'NotFound' }
  }
  if (code === 'CONSTRAINT') {
    return CONSTRAINT_KINDS.find(([pattern]) => pattern.test(message))?.[1]
  }
  return CATEGORIES.get(code)
}

export const classifyDuckdb = (
  _chain: object[],
  message: string
): DriverErrorClassification | null => {
  const prefix = TYPE_PREFIX.exec(message)?.groups?.prefix
  const code = prefix ? CODES_BY_PREFIX.get(prefix) : undefined
  return code
    ? { code, ...(getCategory(code, message) ?? { tag: 'DriverFailure' }) }
    : null
}
