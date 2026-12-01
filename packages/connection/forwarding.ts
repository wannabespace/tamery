import type { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect } from 'effect'

import { toDriverError } from './errors/to-driver-error'
import { SSH_ELSEWHERE } from './ssh/params'
import type { tunnelSocket } from './ssh/socket'
import { describeConnectionString } from './utils'

export interface Destination {
  host: string
  port: number
}

export interface Forwarding {
  encrypted: boolean
  // WARN(engine): No parameter: pg calls its `stream` option with its own config.
  socket: () => ReturnType<typeof tunnelSocket>
  socketTo: (destination: Destination) => ReturnType<typeof tunnelSocket>
}

export type OpenForwarding = (
  connectionString: string
) => Effect.Effect<Forwarding | null, Error>

let getForwarding: OpenForwarding = Effect.fn(function* noForwarding(
  connectionString: string
) {
  if (describeConnectionString(connectionString).usesSsh) {
    return yield* Effect.fail(new Error(SSH_ELSEWHERE))
  }
  return null
})

// WARN(contract): Nothing else may import ssh2, so the proxies never load it.
export const forwarding = {
  of: (connectionString: string) => getForwarding(connectionString),
  open: (dialect: Dialect, connectionString: string) =>
    Effect.suspend(() => forwarding.of(connectionString)).pipe(
      Effect.catchDefect((defect) => Effect.fail(defect)),
      Effect.mapError((cause) => toDriverError(dialect, cause))
    ),
  use: (open: OpenForwarding) => {
    getForwarding = open
  },
}
