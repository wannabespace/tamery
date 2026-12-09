import type { Dialect } from '@tamery/shared/enums/connection-type'

export const loaders = {
  clickhouse: () => import('./clickhouse'),
  duckdb: () => import('./duckdb'),
  mongodb: () => import('./mongodb'),
  mssql: () => import('./mssql'),
  mysql: () => import('./mysql'),
  oracle: () => import('./oracle'),
  postgres: () => import('./postgres'),
  sqlite: () => import('./sqlite'),
} satisfies Record<Dialect, unknown>
