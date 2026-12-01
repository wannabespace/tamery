import type { Dialect } from '@tamery/shared/enums/connection-type'
import { Duration, Effect, Layer, LayerMap } from 'effect'

const DIALECTS = {
  clickhouse: () => import('./clickhouse'),
  duckdb: () => import('./duckdb'),
  mongodb: () => import('./mongodb'),
  mssql: () => import('./mssql'),
  mysql: () => import('./mysql'),
  oracle: () => import('./oracle'),
  postgres: () => import('./postgres'),
  sqlite: () => import('./sqlite'),
} satisfies Record<Dialect, unknown>

export class Executors extends LayerMap.Service<Executors>()(
  'connection/Executors',
  {
    idleTimeToLive: Duration.infinity,
    lookup: (dialect: Dialect) =>
      Layer.unwrap(
        Effect.promise(DIALECTS[dialect]).pipe(
          Effect.map((loaded) => loaded.layer)
        )
      ),
  }
) {}
