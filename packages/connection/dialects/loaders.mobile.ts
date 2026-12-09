import type { Dialect } from '@tamery/shared/enums/connection-type'
import { unsupported } from '@tamery/shared/utils/unsupported'

// WARN(sync): The engines a phone opens: `mobile` in `apps/app/src/core/catalog/capabilities.ts` lists the same, the rest go through the cloud proxy.
export const loaders = {
  clickhouse: () => import('./clickhouse'),
  duckdb: unsupported('DuckDB on this device'),
  mongodb: unsupported('MongoDB on this device'),
  mssql: unsupported('SQL Server on this device'),
  mysql: () => import('./mysql'),
  oracle: unsupported('Oracle on this device'),
  postgres: () => import('./postgres'),
  sqlite: () => import('./sqlite'),
} satisfies Record<Dialect, unknown>
