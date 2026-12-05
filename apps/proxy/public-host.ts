import { connect } from 'node:net'

import { connectionParts } from '@tamery/connection/connection-parts'
import type { Destination, Forwarding } from '@tamery/connection/forwarding'
import { readConnectionString } from '@tamery/connection/parse-connection-string'
import { SSH_ELSEWHERE } from '@tamery/connection/ssh/params'
import { tunnelSocket } from '@tamery/connection/ssh/socket'
import { describeConnectionString, FILE_PARAMS } from '@tamery/connection/utils'
import { getPublicAddress } from '@tamery/shared/net/public-host-node'
import { toError } from '@tamery/shared/utils'
import { Effect, Predicate } from 'effect'

import {
  CertificateFilesUnreadable,
  HostNotFound,
  MachineCredentialsUnsupported,
  PrivateHost,
} from './errors'

const SRV_SCHEME = 'mongodb+srv'
// WARN(engine): Any other lookup failure is the proxy's own resolver failing, so it stays a 500.
const UNKNOWN_HOST_CODES = new Set(['ENODATA', 'ENOTFOUND'])

const isUnknownHost = (error: Error) =>
  Predicate.hasProperty(error, 'code') &&
  UNKNOWN_HOST_CODES.has(String(error.code))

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
        catch: toError,
        try: () => getPublicAddress(host),
      }).pipe(
        Effect.catchIf(
          isUnknownHost,
          ({ message }) => Effect.fail(new HostNotFound({ message })),
          Effect.die
        )
      )
    : null
  if (!address) {
    return yield* new PrivateHost()
  }
})
