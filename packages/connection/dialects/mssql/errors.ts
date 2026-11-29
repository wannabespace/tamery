import { Predicate } from 'effect'

import { getCategoryTable } from '../../errors/categories'
import { findCodeOfNumber, getFieldValues } from '../../errors/cause-chain'
import type { DriverErrorClassification } from '../../errors/errors'
import type { MssqlErrorCode } from './codes'
import { MSSQL_ERROR_CODES } from './codes'

const CATEGORIES = getCategoryTable<MssqlErrorCode>(
  {
    AccessDenied: [
      'COLUMN_PERMISSION_DENIED',
      'FIREWALL_BLOCKED',
      'OBJECT_PERMISSION_DENIED',
      'STATEMENT_PERMISSION_DENIED',
    ],
    AuthFailed: [
      'ACCOUNT_LOCKED',
      'LOGIN_FAILED',
      'PASSWORD_EXPIRED',
      'PASSWORD_MUST_CHANGE',
    ],
    Conflict: ['DEADLOCK_VICTIM', 'LOCK_TIMEOUT', 'SNAPSHOT_CONFLICT'],
    ConnectionFailed: ['CANNOT_OPEN_SERVER'],
    NotFound: [
      'CANNOT_OPEN_DATABASE',
      'DATABASE_NOT_FOUND',
      'INVALID_COLUMN',
      'INVALID_OBJECT',
      'PROCEDURE_NOT_FOUND',
    ],
    QuerySyntaxError: [
      'INCORRECT_SYNTAX',
      'INCORRECT_SYNTAX_KEYWORD',
      'UNCLOSED_QUOTATION',
    ],
    ResourceLimit: [
      'FILEGROUP_FULL',
      'INSUFFICIENT_MEMORY',
      'RESOURCE_LIMIT',
      'TRANSACTION_LOG_FULL',
    ],
  },
  { notNull: ['NOT_NULL'], unique: ['UNIQUE_CONSTRAINT', 'UNIQUE_INDEX'] }
)

const CLIENT_CODES = getCategoryTable({
  AuthFailed: ['ELOGIN'],
  Cancelled: ['ECANCEL'],
  ConnectionFailed: ['ECONNCLOSED', 'EINSTLOOKUP', 'ESOCKET'],
})

const CHECK_CONSTRAINT = 'CHECK constraint'

const classifyClientCode = (
  chain: object[]
): DriverErrorClassification | null => {
  const clientCode =
    getFieldValues(chain, 'code').find(Predicate.isString) ?? null
  if (clientCode === 'ETIMEOUT') {
    return {
      clientCode,
      code: null,
      tag: getFieldValues(chain, 'name').includes('ConnectionError')
        ? 'ConnectionFailed'
        : 'Timeout',
    }
  }
  const category = clientCode ? CLIENT_CODES.get(clientCode) : undefined
  return category ? { clientCode, code: null, ...category } : null
}

export const classifyMssql = (
  chain: object[],
  message: string
): DriverErrorClassification | null => {
  const code = findCodeOfNumber(
    MSSQL_ERROR_CODES,
    getFieldValues(chain, 'number')
  )
  if (code === 'CHECK_OR_FOREIGN_KEY') {
    return {
      code,
      kind: message.includes(CHECK_CONSTRAINT) ? 'check' : 'foreignKey',
      tag: 'ConstraintViolation',
    }
  }
  if (code) {
    return { code, ...(CATEGORIES.get(code) ?? { tag: 'DriverFailure' }) }
  }
  return classifyClientCode(chain)
}
