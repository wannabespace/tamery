import { Predicate } from 'effect'

import { getCategoryTable } from '../../errors/categories'
import {
  findCodeOfNumber,
  getFieldValues,
  isCodeOf,
} from '../../errors/cause-chain'
import type { DriverErrorClassification } from '../../errors/errors'
import type { MongodbErrorCode } from './codes'
import { MONGODB_ERROR_CODES } from './codes'

const CATEGORIES = getCategoryTable<MongodbErrorCode>(
  {
    AccessDenied: ['Unauthorized'],
    AuthFailed: ['AuthenticationFailed'],
    Cancelled: ['ClientDisconnect', 'CursorKilled', 'Interrupted'],
    Conflict: ['LockBusy', 'LockTimeout', 'WriteConflict'],
    ConnectionFailed: [
      'HostNotFound',
      'HostUnreachable',
      'InterruptedAtShutdown',
      'NotWritablePrimary',
      'ShutdownInProgress',
      'SocketException',
    ],
    NotFound: ['NamespaceNotFound'],
    QuerySyntaxError: ['FailedToParse'],
    ResourceLimit: [
      'ExceededMemoryLimit',
      'QueryExceededMemoryLimitNoDiskUseAllowed',
      'TooManyLogicalSessions',
    ],
    Timeout: ['ExceededTimeLimit', 'MaxTimeMSExpired', 'NetworkTimeout'],
  },
  { check: ['DocumentValidationFailure'], unique: ['DuplicateKey'] }
)

const DRIVER_ERRORS = getCategoryTable({
  ConnectionFailed: [
    'MongoNetworkError',
    'MongoNetworkTimeoutError',
    'MongoNotConnectedError',
    'MongoServerSelectionError',
    'MongoTopologyClosedError',
  ],
  Timeout: ['MongoOperationTimeoutError'],
})

export const classifyMongodb = (
  chain: object[]
): DriverErrorClassification | null => {
  const code =
    getFieldValues(chain, 'codeName').find(isCodeOf(MONGODB_ERROR_CODES)) ??
    findCodeOfNumber(MONGODB_ERROR_CODES, getFieldValues(chain, 'code'))
  if (code) {
    return { code, ...(CATEGORIES.get(code) ?? { tag: 'DriverFailure' }) }
  }
  const clientCode = getFieldValues(chain, 'name')
    .filter(Predicate.isString)
    .find((name) => DRIVER_ERRORS.has(name))
  const category = clientCode ? DRIVER_ERRORS.get(clientCode) : undefined
  return category ? { clientCode, code: null, ...category } : null
}
