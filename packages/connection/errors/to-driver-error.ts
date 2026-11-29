import { Dialect } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { toError } from '@tamery/shared/utils'
import { Predicate, Redacted, Schema } from 'effect'

import { classifyClickhouse } from '../dialects/clickhouse/errors'
import { classifyDuckdb } from '../dialects/duckdb/errors'
import { classifyMongodb } from '../dialects/mongodb/errors'
import { classifyMssql } from '../dialects/mssql/errors'
import { classifyMysql } from '../dialects/mysql/errors'
import { classifyOracle } from '../dialects/oracle/errors'
import { classifyPostgres } from '../dialects/postgres/errors'
import { classifySqlite } from '../dialects/sqlite/errors'
import { getCauseChain, getFieldValues } from './cause-chain'
import type { DriverError, DriverErrorClassification } from './errors'
import {
  AccessDenied,
  AuthFailed,
  Cancelled,
  Conflict,
  ConnectionFailed,
  ConstraintViolation,
  DriverErrorSchema,
  DriverFailure,
  NotFound,
  QuerySyntaxError,
  ResourceLimit,
  Timeout,
} from './errors'
import { classifyNetwork } from './network'

const CLASSIFIERS = {
  [Dialect.ClickHouse]: classifyClickhouse,
  [Dialect.DuckDB]: classifyDuckdb,
  [Dialect.MongoDB]: classifyMongodb,
  [Dialect.MSSQL]: classifyMssql,
  [Dialect.MySQL]: classifyMysql,
  [Dialect.Oracle]: classifyOracle,
  [Dialect.Postgres]: classifyPostgres,
  [Dialect.SQLite]: classifySqlite,
} satisfies Record<
  Dialect,
  (chain: object[], message: string) => DriverErrorClassification | null
>

const ERRORS = {
  AccessDenied,
  AuthFailed,
  Cancelled,
  Conflict,
  ConnectionFailed,
  DriverFailure,
  NotFound,
  QuerySyntaxError,
  ResourceLimit,
  Timeout,
}

const UNKNOWN: DriverErrorClassification = { code: null, tag: 'DriverFailure' }

const isDriverError = Schema.is(DriverErrorSchema)

export const toDriverError = (
  dialect: Dialect,
  cause: unknown
): DriverError => {
  if (isDriverError(cause)) {
    return cause
  }
  const chain = getCauseChain(cause)
  const message = redactSecrets(toError(cause).message)
  const found =
    CLASSIFIERS[dialect](chain, message) ??
    classifyNetwork(chain, message) ??
    UNKNOWN
  const fields = {
    cause: Redacted.make(cause),
    clientCode: found.clientCode ?? null,
    code: found.code,
    dialect,
    message,
    sqlState: found.sqlState ?? null,
  }
  return found.tag === 'ConstraintViolation'
    ? new ConstraintViolation({
        ...fields,
        constraint:
          getFieldValues(chain, 'constraint').find(Predicate.isString) ?? null,
        kind: found.kind,
        table: getFieldValues(chain, 'table').find(Predicate.isString) ?? null,
      })
    : new ERRORS[found.tag](fields)
}
