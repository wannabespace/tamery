import { getCategoryTable } from '../../errors/categories'
import {
  findCodeOfNumber,
  getFieldValues,
  isCodeOf,
} from '../../errors/cause-chain'
import type { DriverErrorClassification } from '../../errors/errors'
import type { ClickhouseErrorCode } from './codes'
import { CLICKHOUSE_ERROR_CODES } from './codes'

const CATEGORIES = getCategoryTable<ClickhouseErrorCode>(
  {
    AccessDenied: ['ACCESS_DENIED', 'READONLY'],
    AuthFailed: [
      'AUTHENTICATION_FAILED',
      'REQUIRED_PASSWORD',
      'UNKNOWN_USER',
      'WRONG_PASSWORD',
    ],
    Cancelled: ['QUERY_WAS_CANCELLED'],
    Conflict: ['DEADLOCK_AVOIDED'],
    ConnectionFailed: ['ALL_CONNECTION_TRIES_FAILED', 'NETWORK_ERROR'],
    NotFound: [
      'NO_SUCH_COLUMN_IN_TABLE',
      'UNKNOWN_DATABASE',
      'UNKNOWN_FUNCTION',
      'UNKNOWN_IDENTIFIER',
      'UNKNOWN_TABLE',
    ],
    QuerySyntaxError: ['SYNTAX_ERROR'],
    ResourceLimit: [
      'MEMORY_LIMIT_EXCEEDED',
      'QUOTA_EXCEEDED',
      'TOO_MANY_ROWS_OR_BYTES',
      'TOO_MANY_SIMULTANEOUS_QUERIES',
    ],
    Timeout: ['SOCKET_TIMEOUT', 'TIMEOUT_EXCEEDED'],
  },
  { check: ['VIOLATED_CONSTRAINT'] }
)

export const classifyClickhouse = (
  chain: object[]
): DriverErrorClassification | null => {
  const code =
    getFieldValues(chain, 'type').find(isCodeOf(CLICKHOUSE_ERROR_CODES)) ??
    findCodeOfNumber(CLICKHOUSE_ERROR_CODES, getFieldValues(chain, 'code'))
  return code
    ? { code, ...(CATEGORIES.get(code) ?? { tag: 'DriverFailure' }) }
    : null
}
