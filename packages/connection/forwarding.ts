import { SSH_ELSEWHERE } from './ssh/params'
import type { tunnelSocket } from './ssh/socket'
import { describeConnectionString } from './utils'

export interface Destination {
  host: string
  port: number
}

export interface Forwarding {
  encrypted: boolean
  // oxlint-disable-next-line tamery/no-comments
  // No argument on purpose: pg calls its `stream` option with its own config.
  socket: () => ReturnType<typeof tunnelSocket>
  socketTo: (destination: Destination) => ReturnType<typeof tunnelSocket>
}

let getForwarding = (connectionString: string): Promise<Forwarding | null> => {
  if (describeConnectionString(connectionString).usesSsh) {
    throw new Error(SSH_ELSEWHERE)
  }
  return Promise.resolve(null)
}

// oxlint-disable-next-line tamery/no-comments
// Sockets resolve once the SSH session is open, so a driver's connect timeout never runs during the host-key prompt. Nothing else imports ssh2, so the proxies never load it.
export const forwarding = {
  of: (connectionString: string) => getForwarding(connectionString),
  use: (open: typeof getForwarding) => {
    getForwarding = open
  },
}
