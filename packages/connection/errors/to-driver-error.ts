import { Dialect } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { toError } from '@tamery/shared/utils'
import { Schema } from 'effect'

import { getCauseChain, getFieldValues, isString } from './cause-chain'
import { classifyClickhouse } from './clickhouse'
import { classifyDuckdb } from './duckdb'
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
import { classifyMongodb } from './mongodb'
import { classifyMssql } from './mssql'
import { classifyMysql } from './mysql'
import { classifyNetwork } from './network'
import { classifyOracle } from './oracle'
import { classifyPostgres } from './postgres'
import { classifySqlite } from './sqlite'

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
    clientCode: found.clientCode ?? null,
    code: found.code,
    dialect,
    message,
    sqlState: found.sqlState ?? null,
  }
  return found.tag === 'ConstraintViolation'
    ? new ConstraintViolation({
        ...fields,
        constraint: getFieldValues(chain, 'constraint').find(isString) ?? null,
        kind: found.kind,
        table: getFieldValues(chain, 'table').find(isString) ?? null,
      })
    : new ERRORS[found.tag](fields)
}
