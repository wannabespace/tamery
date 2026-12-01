import { getCategoryTable } from '../../errors/categories'
import {
  findCodeOfNumber,
  getFieldValues,
  isCodeOf,
} from '../../errors/cause-chain'
import type {
  DriverErrorCategory,
  DriverErrorClassification,
} from '../../errors/errors'
import type { SqliteErrorCode } from './codes'
import { SQLITE_ERROR_CODES } from './codes'

const CATEGORIES = getCategoryTable<SqliteErrorCode>(
  {
    AccessDenied: ['SQLITE_AUTH', 'SQLITE_PERM', 'SQLITE_READONLY'],
    Cancelled: ['SQLITE_INTERRUPT'],
    Conflict: ['SQLITE_BUSY', 'SQLITE_LOCKED'],
    NotFound: ['SQLITE_CANTOPEN'],
    ResourceLimit: ['SQLITE_FULL', 'SQLITE_NOMEM', 'SQLITE_TOOBIG'],
  },
  {
    check: ['SQLITE_CONSTRAINT_CHECK'],
    foreignKey: ['SQLITE_CONSTRAINT_FOREIGNKEY'],
    notNull: ['SQLITE_CONSTRAINT_NOTNULL'],
    unique: ['SQLITE_CONSTRAINT_PRIMARYKEY', 'SQLITE_CONSTRAINT_UNIQUE'],
  }
)

const PRIMARY_CODE_BITS = 256

const CODE_IN_TEXT = /\b(?<code>SQLITE_[A-Z_]+)\b/u

// WARN(engine): SQLite answers both with the bare SQLITE_ERROR, so only the text tells them apart.
const SYNTAX_FAILURE = /syntax error|incomplete input/u
const MISSING_OBJECT =
  /\bno such (?:column|function|index|module|table|view)\b/u

const getGenericCategory = (message: string): DriverErrorCategory => {
  if (SYNTAX_FAILURE.test(message)) {
    return { tag: 'QuerySyntaxError' }
  }
  return MISSING_OBJECT.test(message)
    ? { tag: 'NotFound' }
    : { tag: 'DriverFailure' }
}

const isSqliteCode = isCodeOf(SQLITE_ERROR_CODES)

export const classifySqlite = (
  chain: object[],
  message: string
): DriverErrorClassification | null => {
  const code =
    getFieldValues(chain, 'extendedCode').find(isSqliteCode) ??
    getFieldValues(chain, 'code').find(isSqliteCode) ??
    findCodeOfNumber(SQLITE_ERROR_CODES, [
      ...getFieldValues(chain, 'errcode'),
      ...getFieldValues(chain, 'rawCode'),
      ...getFieldValues(chain, 'errno'),
    ]) ??
    [CODE_IN_TEXT.exec(message)?.groups?.code].find(isSqliteCode) ??
    null
  if (!code) {
    return null
  }
  const primary = findCodeOfNumber(SQLITE_ERROR_CODES, [
    SQLITE_ERROR_CODES[code] % PRIMARY_CODE_BITS,
  ])
  const category =
    CATEGORIES.get(code) ?? (primary ? CATEGORIES.get(primary) : undefined)
  return {
    code,
    ...(category ??
      (primary === 'SQLITE_ERROR'
        ? getGenericCategory(message)
        : { tag: 'DriverFailure' })),
  }
}
