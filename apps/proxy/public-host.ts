import type { LookupAddress } from 'node:dns'
import { lookup } from 'node:dns/promises'
import { BlockList, connect } from 'node:net'

import { connectionParts } from '@tamery/connection/connection-parts'
import type { Destination, Forwarding } from '@tamery/connection/forwarding'
import { readConnectionString } from '@tamery/connection/parse-connection-string'
import { SSH_ELSEWHERE } from '@tamery/connection/ssh/params'
import { tunnelSocket } from '@tamery/connection/ssh/socket'
import { describeConnectionString, FILE_PARAMS } from '@tamery/connection/utils'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'

import {
  CertificateFilesUnreadable,
  MachineCredentialsUnsupported,
  PrivateHost,
} from './errors'

const NON_PUBLIC_NETWORKS = new BlockList()
for (const [network, prefix, family] of [
  ['0.0.0.0', 8, 'ipv4'],
  ['10.0.0.0', 8, 'ipv4'],
  ['100.64.0.0', 10, 'ipv4'],
  ['127.0.0.0', 8, 'ipv4'],
  ['169.254.0.0', 16, 'ipv4'],
  ['172.16.0.0', 12, 'ipv4'],
  ['192.0.0.0', 24, 'ipv4'],
  ['192.168.0.0', 16, 'ipv4'],
  ['198.18.0.0', 15, 'ipv4'],
  ['224.0.0.0', 3, 'ipv4'],
  ['::', 128, 'ipv6'],
  ['::1', 128, 'ipv6'],
  ['64:ff9b::', 96, 'ipv6'],
  ['2002::', 16, 'ipv6'],
  ['fe80::', 10, 'ipv6'],
  ['fc00::', 7, 'ipv6'],
  ['ff00::', 8, 'ipv6'],
] as const) {
  NON_PUBLIC_NETWORKS.addSubnet(network, prefix, family)
}

const SRV_SCHEME = 'mongodb+srv'

const isPublic = ({ address, family }: LookupAddress) =>
  !NON_PUBLIC_NETWORKS.check(address, family === 6 ? 'ipv6' : 'ipv4')

const getPublicAddress = async (hostname: string) => {
  const addresses = await lookup(hostname, { all: true })
  return addresses.every(isPublic) ? (addresses[0] ?? null) : null
}

const guardedConnect = async ({ host, port }: Destination) => {
  const address = await getPublicAddress(host)
  if (!address) {
    throw new PrivateHost()
  }
  // WARN(engine): Set here, as the `tunnelSocket` facade makes the driver's own `setKeepAlive` and `setNoDelay` no-ops.
  return connect({
    family: address.family,
    host: address.address,
    keepAlive: true,
    noDelay: true,
    port,
  })
}

const connectGuarded = (destination: Destination) =>
  Effect.tryPromise({
    catch: toError,
    try: () => guardedConnect(destination),
  })

// WARN(security): Every driver socket dials an address checked just before, against DNS rebinding, but Oracle and libsql open their own sockets and skip it.
export const guardedForwarding = Effect.fn(function* guardedForwarding(
  connectionString: string
) {
  if (describeConnectionString(connectionString).usesSsh) {
    return yield* Effect.fail(new Error(SSH_ELSEWHERE))
  }
  const parts = connectionParts.parse(connectionString)
  const target = { host: parts.host, port: Number(connectionParts.port(parts)) }
  return {
    encrypted: false,
    socket: () => tunnelSocket(connectGuarded(target)),
    socketTo: (to: Destination) => tunnelSocket(connectGuarded(to)),
  } satisfies Forwarding
})

// WARN(security): Not authoritative, as `guardedConnect` re-checks every socket, and an empty host is refused because drivers fall back to localhost.
export const assertReachable = Effect.fn(function* assertReachable(
  connectionString: string
) {
  const { host, scheme, searchParams } = readConnectionString(connectionString)
  if (FILE_PARAMS.some((param) => searchParams.has(param))) {
    return yield* new CertificateFilesUnreadable()
  }
  if (describeConnectionString(connectionString).usesMachineCredentials) {
    return yield* new MachineCredentialsUnsupported()
  }
  // WARN(security): An SRV name has no address, so `guardedConnect` checks the servers it lists as the driver dials them.
  if (host && scheme === SRV_SCHEME) {
    return
  }
  const address = host
    ? yield* Effect.tryPromise({
        catch: (cause) => new PrivateHost({ message: toError(cause).message }),
        try: () => getPublicAddress(host),
      })
    : null
  if (!address) {
    return yield* new PrivateHost()
  }
})
