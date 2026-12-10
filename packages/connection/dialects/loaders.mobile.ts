import type {
  Dialect,
  PhoneDialect,
} from '@tamery/shared/enums/connection-type'
import { unsupported } from '@tamery/shared/utils/unsupported'

export const loaders = {
  clickhouse: () => import('./clickhouse'),
  duckdb: unsupported('DuckDB on this device'),
  mongodb: unsupported('MongoDB on this device'),
  mssql: unsupported('SQL Server on this device'),
  mysql: () => import('./mysql'),
  oracle: unsupported('Oracle on this device'),
  postgres: () => import('./postgres'),
  sqlite: () => import('./sqlite'),
} satisfies {
  [D in Dialect]: D extends PhoneDialect ? () => Promise<object> : () => never
}
