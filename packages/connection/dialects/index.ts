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

// WARN: Each dialect loads its driver on first use, so a process never pays for the engines it does not talk to; an infinite idle time keeps its pools for the runtime's life.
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
