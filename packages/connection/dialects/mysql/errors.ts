import { Predicate } from 'effect'

import { getCategoryTable } from '../../errors/categories'
import { getFieldValues, isCodeOf } from '../../errors/cause-chain'
import type { DriverErrorClassification } from '../../errors/errors'
import { classifySqlState } from '../../errors/sql-state'
import type { MysqlErrorCode } from './codes'
import { MYSQL_ERROR_CODES } from './codes'

const CATEGORIES = getCategoryTable<MysqlErrorCode>(
  {
    AccessDenied: [
      'ER_COLUMNACCESS_DENIED_ERROR',
      'ER_DBACCESS_DENIED_ERROR',
      'ER_HOST_NOT_PRIVILEGED',
      'ER_KILL_DENIED_ERROR',
      'ER_OPTION_PREVENTS_STATEMENT',
      'ER_PROCACCESS_DENIED_ERROR',
      'ER_SECURE_TRANSPORT_REQUIRED',
      'ER_SPECIFIC_ACCESS_DENIED_ERROR',
      'ER_TABLEACCESS_DENIED_ERROR',
    ],
    AuthFailed: [
      'ER_ACCESS_DENIED_ERROR',
      'ER_ACCESS_DENIED_NO_PASSWORD_ERROR',
      'ER_ACCOUNT_HAS_BEEN_LOCKED',
      'ER_MUST_CHANGE_PASSWORD_LOGIN',
      'ER_NOT_SUPPORTED_AUTH_MODE',
    ],
    Cancelled: ['ER_QUERY_INTERRUPTED'],
    Conflict: ['ER_LOCK_DEADLOCK', 'ER_LOCK_NOWAIT', 'ER_LOCK_WAIT_TIMEOUT'],
    ConnectionFailed: [
      'ER_HANDSHAKE_ERROR',
      'ER_NET_READ_INTERRUPTED',
      'ER_SERVER_OFFLINE_MODE',
      'ER_SERVER_SHUTDOWN',
    ],
    NotFound: [
      'ER_BAD_DB_ERROR',
      'ER_BAD_FIELD_ERROR',
      'ER_BAD_TABLE_ERROR',
      'ER_NO_SUCH_TABLE',
      'ER_SP_DOES_NOT_EXIST',
      'ER_UNKNOWN_TABLE',
    ],
    QuerySyntaxError: ['ER_EMPTY_QUERY', 'ER_PARSE_ERROR', 'ER_SYNTAX_ERROR'],
    ResourceLimit: [
      'ER_CON_COUNT_ERROR',
      'ER_HOST_IS_BLOCKED',
      'ER_OUTOFMEMORY',
      'ER_OUT_OF_RESOURCES',
      'ER_RECORD_FILE_FULL',
      'ER_TOO_MANY_USER_CONNECTIONS',
      'ER_USER_LIMIT_REACHED',
    ],
    Timeout: ['ER_CLIENT_INTERACTION_TIMEOUT', 'ER_QUERY_TIMEOUT'],
  },
  {
    check: ['ER_CHECK_CONSTRAINT_VIOLATED'],
    foreignKey: [
      'ER_NO_REFERENCED_ROW',
      'ER_NO_REFERENCED_ROW_2',
      'ER_ROW_IS_REFERENCED',
      'ER_ROW_IS_REFERENCED_2',
    ],
    notNull: ['ER_BAD_NULL_ERROR'],
    unique: ['ER_DUP_ENTRY', 'ER_DUP_ENTRY_WITH_KEY_NAME', 'ER_DUP_KEY'],
  }
)

const CLIENT_CODES = new Set([
  'HANDSHAKE_NO_SSL_SUPPORT',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_SEQUENCE_TIMEOUT',
])

export const classifyMysql = (
  chain: object[]
): DriverErrorClassification | null => {
  const codes = getFieldValues(chain, 'code')
  const code = codes.find(isCodeOf(MYSQL_ERROR_CODES)) ?? null
  const sqlState =
    getFieldValues(chain, 'sqlState').find(Predicate.isString) ?? null
  const category =
    (code && CATEGORIES.get(code)) ??
    (sqlState ? classifySqlState(sqlState) : null)
  if (category || code) {
    return { code, sqlState, ...(category ?? { tag: 'DriverFailure' }) }
  }
  const clientCode = codes
    .filter(Predicate.isString)
    .find((value) => CLIENT_CODES.has(value))
  return clientCode ? { clientCode, code: null, tag: 'ConnectionFailed' } : null
}
