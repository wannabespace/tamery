import { Dialect } from '@tamery/shared/enums/connection-type'
import { dialects } from '@tamery/sql'
import type { Effect, Scope } from 'effect'

import type { QueryExecuteResult, RunOptions } from '../..'
import type { DriverError } from '../../../errors/errors'
import type { TxHandle } from '../../transactions'

export const DUCKDB = dialects[Dialect.DuckDB]

export interface DuckdbTransport {
  run: (
    args: {
      connectionString: string
      sql: string
      values: unknown[]
    } & RunOptions
  ) => Effect.Effect<QueryExecuteResult, DriverError>
  transaction: (
    connectionString: string,
    readOnly: boolean
  ) => Effect.Effect<TxHandle, DriverError, Scope.Scope>
  openSession: (
    connectionString: string
  ) => Effect.Effect<TxHandle, DriverError, Scope.Scope>
}
