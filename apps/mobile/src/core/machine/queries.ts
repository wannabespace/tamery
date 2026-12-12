import { DriverFailed } from '@tamery/query-proxy/errors'
import { Effect, Layer } from 'effect'

import type { RemoteCalls } from '../engine/remote-calls'
import { MachineQueries } from '../engine/remote-calls'
import type { Keychain } from '../storage/keychain'
import type { MachineClient, MachineClients } from './client'
import { MachineFailed, MachineUnreachable } from './errors'
import { pairedCall } from './machine'
import type { MachinePairing } from './pairings'

const ASKED_AT_THE_MACHINE = new Set([
  'NeedsSecrets',
  'Unconfirmed',
  'UnknownHostKey',
])

const toFailure = (failed: {
  readonly _tag: string
  readonly message: string
}) => {
  if (failed instanceof DriverFailed) {
    return failed.failure
  }
  if (failed instanceof MachineUnreachable) {
    return failed
  }
  return new MachineFailed({
    message: ASKED_AT_THE_MACHINE.has(failed._tag)
      ? 'The machine needs an answer this iPhone can’t give. Open this connection in Tamery on that computer once, then try again here.'
      : failed.message,
    reason: failed._tag,
  })
}

const make = Effect.gen(function* makeMachineQueries() {
  const context = yield* Effect.context<Keychain | MachineClients>()
  const onMachine =
    (pairing: MachinePairing) =>
    <A, E extends { readonly _tag: string; readonly message: string }>(
      call: (client: MachineClient) => Effect.Effect<A, E>
    ) =>
      pairedCall(pairing, call).pipe(
        Effect.mapError(toFailure),
        Effect.provideContext(context)
      )
  return {
    /** WARN(security): By id only: the machine opens the connection with its own copy, so no string leaves this iPhone. */
    calls: (pairing: MachinePairing): RemoteCalls => {
      const run = onMachine(pairing)
      return {
        BeginTransaction: (input) =>
          run((client) => client.BeginTransaction(input)),
        CancelQuery: (input) => run((client) => client.CancelQuery(input)),
        ExecuteQuery: (input) => run((client) => client.ExecuteQuery(input)),
        ExecuteTransactionQuery: (input) =>
          run((client) => client.ExecuteTransactionQuery(input)),
        RollbackTransaction: (input) =>
          run((client) => client.RollbackTransaction(input)),
      }
    },
  }
})

export const machineQueriesLayer = Layer.effect(MachineQueries, make)
