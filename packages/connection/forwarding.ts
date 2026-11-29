import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { SSH_ELSEWHERE } from './ssh/params'
import type { tunnelSocket } from './ssh/socket'
import { describeConnectionString } from './utils'

export interface Destination {
  host: string
  port: number
}

export interface Forwarding {
  encrypted: boolean
  // WARN: No parameter: pg calls its `stream` option with its own config.
  socket: () => ReturnType<typeof tunnelSocket>
  socketTo: (destination: Destination) => ReturnType<typeof tunnelSocket>
}

let getForwarding = (connectionString: string): Promise<Forwarding | null> => {
  if (describeConnectionString(connectionString).usesSsh) {
    throw new Error(SSH_ELSEWHERE)
  }
  return Promise.resolve(null)
}

// WARN: Nothing else may import ssh2, so the proxies never load it.
export const forwarding = {
  of: (connectionString: string) => getForwarding(connectionString),
  open: (connectionString: string) =>
    Effect.tryPromise({
      catch: toError,
      try: () => forwarding.of(connectionString),
    }),
  use: (open: typeof getForwarding) => {
    getForwarding = open
  },
}
