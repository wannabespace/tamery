import type { Dialect } from '@tamery/shared/enums/connection-type'
import { Duration, Effect, Layer, LayerMap } from 'effect'

import { loaders } from './loaders'

export class Executors extends LayerMap.Service<Executors>()(
  'connection/Executors',
  {
    idleTimeToLive: Duration.infinity,
    lookup: (dialect: Dialect) =>
      Layer.unwrap(
        Effect.promise(loaders[dialect]).pipe(
          Effect.map((loaded) => loaded.layer)
        )
      ),
  }
) {}
