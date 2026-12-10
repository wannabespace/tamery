import { Dialect } from '@tamery/shared/enums/connection-type'
import { objectEntries } from '@tamery/shared/utils'
import { Redacted, Schema, SchemaGetter } from 'effect'

import type { ClickhouseErrorCode } from '../dialects/clickhouse/codes'
import { CLICKHOUSE_ERROR_CODES } from '../dialects/clickhouse/codes'
import type { DuckdbErrorCode } from '../dialects/duckdb/codes'
import { DUCKDB_ERROR_CODES } from '../dialects/duckdb/codes'
import type { MongodbErrorCode } from '../dialects/mongodb/codes'
import { MONGODB_ERROR_CODES } from '../dialects/mongodb/codes'
import type { MssqlErrorCode } from '../dialects/mssql/codes'
import { MSSQL_ERROR_CODES } from '../dialects/mssql/codes'
import type { MysqlErrorCode } from '../dialects/mysql/codes'
import { MYSQL_ERROR_CODES } from '../dialects/mysql/codes'
import type { OracleErrorCode } from '../dialects/oracle/codes'
import { ORACLE_ERROR_CODES } from '../dialects/oracle/codes'
import type { PostgresErrorCode } from '../dialects/postgres/codes'
import { POSTGRES_ERROR_CODES } from '../dialects/postgres/codes'
import type { SqliteErrorCode } from '../dialects/sqlite/codes'
import { SQLITE_ERROR_CODES } from '../dialects/sqlite/codes'

export interface DialectErrorCodes {
  [Dialect.ClickHouse]: ClickhouseErrorCode
  [Dialect.DuckDB]: DuckdbErrorCode
  [Dialect.MongoDB]: MongodbErrorCode
  [Dialect.MSSQL]: MssqlErrorCode
  [Dialect.MySQL]: MysqlErrorCode
  [Dialect.Oracle]: OracleErrorCode
  [Dialect.Postgres]: PostgresErrorCode
  [Dialect.SQLite]: SqliteErrorCode
}

export type DriverErrorCode = DialectErrorCodes[Dialect]

const REDACTED = '<redacted>'

const driverFields = {
  // WARN(security): The driver's own error can carry the connection string and row values; it encodes as the plain `<redacted>` text, which survives a structured clone.
  cause: Schema.Redacted(Schema.Unknown).pipe(
    Schema.encodeTo(Schema.Literal(REDACTED), {
      decode: SchemaGetter.transform(() => Redacted.make<unknown>(REDACTED)),
      encode: SchemaGetter.transform((): typeof REDACTED => REDACTED),
    })
  ),
  clientCode: Schema.NullOr(Schema.String),
  code: Schema.NullOr(
    Schema.Literals(
      objectEntries({
        ...CLICKHOUSE_ERROR_CODES,
        ...DUCKDB_ERROR_CODES,
        ...MONGODB_ERROR_CODES,
        ...MSSQL_ERROR_CODES,
        ...MYSQL_ERROR_CODES,
        ...ORACLE_ERROR_CODES,
        ...POSTGRES_ERROR_CODES,
        ...SQLITE_ERROR_CODES,
      }).map(([code]) => code)
    )
  ),
  dialect: Schema.Enum(Dialect),
  message: Schema.String,
  sqlState: Schema.NullOr(Schema.String),
}

export class ConnectionFailed extends Schema.TaggedError<ConnectionFailed>()(
  'ConnectionFailed',
  driverFields
) {}

export class AuthFailed extends Schema.TaggedError<AuthFailed>()(
  'AuthFailed',
  driverFields
) {}

export class AccessDenied extends Schema.TaggedError<AccessDenied>()(
  'AccessDenied',
  driverFields
) {}

export class NotFound extends Schema.TaggedError<NotFound>()(
  'NotFound',
  driverFields
) {}

export class QuerySyntaxError extends Schema.TaggedError<QuerySyntaxError>()(
  'QuerySyntaxError',
  driverFields
) {}

export const CONSTRAINT_KINDS = [
  'check',
  'foreignKey',
  'notNull',
  'unique',
] as const

export class ConstraintViolation extends Schema.TaggedError<ConstraintViolation>()(
  'ConstraintViolation',
  {
    ...driverFields,
    constraint: Schema.NullOr(Schema.String),
    kind: Schema.Literals(CONSTRAINT_KINDS),
    table: Schema.NullOr(Schema.String),
  }
) {}

export class Conflict extends Schema.TaggedError<Conflict>()(
  'Conflict',
  driverFields
) {}

export class Cancelled extends Schema.TaggedError<Cancelled>()(
  'Cancelled',
  driverFields
) {}

export class Timeout extends Schema.TaggedError<Timeout>()(
  'Timeout',
  driverFields
) {}

export class ResourceLimit extends Schema.TaggedError<ResourceLimit>()(
  'ResourceLimit',
  driverFields
) {}

export class DriverFailure extends Schema.TaggedError<DriverFailure>()(
  'DriverFailure',
  driverFields
) {}

export const DriverErrorSchema = Schema.Union([
  ConnectionFailed,
  AuthFailed,
  AccessDenied,
  NotFound,
  QuerySyntaxError,
  ConstraintViolation,
  Conflict,
  Cancelled,
  Timeout,
  ResourceLimit,
  DriverFailure,
])

export type DriverError = typeof DriverErrorSchema.Type

export const isDriverError = Schema.is(DriverErrorSchema)

export type DriverErrorCategory =
  | { kind: (typeof CONSTRAINT_KINDS)[number]; tag: 'ConstraintViolation' }
  | { tag: Exclude<DriverError['_tag'], 'ConstraintViolation'> }

export type DriverErrorClassification = DriverErrorCategory & {
  clientCode?: string | null
  code: DriverErrorCode | null
  sqlState?: string | null
}

export class ConnectionStringNotFound extends Schema.TaggedError<ConnectionStringNotFound>()(
  'ConnectionStringNotFound',
  { message: Schema.String }
) {}
