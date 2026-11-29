import { Dialect } from '@tamery/shared/enums/connection-type'
import { dialects } from '@tamery/sql'

import type { QueryExecuteResult, RunOptions } from '../..'
import type { TxHandle } from '../../transactions'

export const DUCKDB = dialects[Dialect.DuckDB]

export interface DuckdbTransport {
  run: (
    args: {
      connectionString: string
      sql: string
      values: unknown[]
    } & RunOptions
  ) => Promise<QueryExecuteResult>
  transaction: (
    connectionString: string,
    readOnly: boolean
  ) => Promise<TxHandle>
  openSession: (connectionString: string) => Promise<TxHandle>
}
