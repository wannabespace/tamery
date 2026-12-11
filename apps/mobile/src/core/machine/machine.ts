import { Unauthorized } from '@tamery/shared/errors/http'
import { PairingFailed } from '@tamery/shared/errors/machine'
import type { MachineId } from '@tamery/shared/machine'
import { machineLink } from '@tamery/shared/machine-link'
import { pairMachine } from '@tamery/shared/machine-pairing'
import { Effect } from 'effect'

import { posthog } from '../analytics/posthog'
import { ApiClient } from '../api/api'
import { queryClient } from '../query-client'
import { sessionUser } from '../storage/preferences'
import type { MachineClient } from './client'
import { machineCall, toAddress } from './client'
import type { MachinePairing } from './pairings'
import { clearPairing, machinePairings, savePairing } from './pairings'
import { ensureConnected, forget, machineStatusKey, toStatus } from './status'

export const pairedCall = <A, E, R>(
  pairing: MachinePairing,
  call: (client: MachineClient) => Effect.Effect<A, E, R>
) =>
  Effect.andThen(ensureConnected(pairing), () =>
    machineCall(toAddress(pairing, pairing.secret), call)
  ).pipe(
    Effect.catchIf(
      (failure) => failure instanceof Unauthorized,
      () => Effect.andThen(forget(pairing), Effect.fail)
    )
  )

const unpair = Effect.fn(function* unpair(pairing: MachinePairing) {
  yield* Effect.ignoreCause(
    pairedCall(pairing, (client) => client.UnpairBrowser())
  )
  yield* clearPairing(pairing)
  queryClient.removeQueries({ queryKey: machineStatusKey(pairing) })
})

export const machine = {
  /** WARN(security): Only over the link: an iPhone has no machine at 127.0.0.1, and the link is sealed to the key Tamery lists for it. */
  pair: Effect.fn(function* pair({
    confirmCode,
    machineId,
    onCode,
  }: {
    confirmCode: (question: {
      code: string
      name: string
    }) => Effect.Effect<boolean>
    machineId: MachineId
    onCode: (code: string) => void
  }) {
    const user = sessionUser.get()
    if (!user) {
      return yield* new PairingFailed({
        message: 'Sign in to connect a machine.',
      })
    }
    const api = yield* ApiClient
    const listed = yield* api.GetMachineLink({ machineId }).pipe(
      Effect.mapError(
        () =>
          new PairingFailed({
            message:
              'Tamery could not look up how to reach the machine. Try again.',
          })
      )
    )
    if (!listed) {
      return yield* new PairingFailed({
        message:
          'This iPhone reaches a machine only through Tamery. Update Tamery on that computer and keep it open, then try again.',
      })
    }
    const link = { key: listed.publicKey, machineId }
    const { info, ...paired } = yield* pairMachine({
      attest: (attestation) => api.AttestMachine(attestation),
      calls: {
        OfferPairing: (input) =>
          machineCall(toAddress(link, null), (client) =>
            client.OfferPairing(input)
          ),
        PairBrowser: (input) =>
          machineCall(toAddress(link, null), (client) =>
            client.PairBrowser(input)
          ),
      },
      confirmCode,
      label: 'Tamery on iPhone',
      link,
      machineId,
      onCode,
      revoke: (secret) =>
        machineCall(toAddress(link, secret), (client) =>
          client.UnpairBrowser()
        ),
      url: machineLink.origin(machineId),
      userId: user.id,
      verify: (attestation) => api.VerifyMachineAttestation(attestation),
    })
    const pairing: MachinePairing = {
      ...paired,
      key: link.key,
      machineId,
      name: info.name,
    }
    const replaced = machinePairings.get()[machineId]
    if (replaced) {
      yield* unpair(replaced)
    }
    yield* savePairing(pairing)
    queryClient.setQueryData(machineStatusKey(pairing), toStatus(info.protocol))
    return pairing
  }),
  /** WARN(security): Revokes the secret on the machine before forgetting it here, so a copy taken from this iPhone stops working too. */
  unpair: Effect.fn(function* unpairOne(pairing: MachinePairing) {
    yield* unpair(pairing)
    void posthog.capture('machine_unpaired')
  }),
  /** WARN(security): Gives up after seconds, so signing out never waits on an offline machine; `forgetPairings` then drops what is left. */
  revokeAll: Effect.suspend(() =>
    Effect.forEach(Object.values(machinePairings.get()), unpair, {
      concurrency: 'unbounded',
      discard: true,
    })
  ).pipe(Effect.timeout('5 seconds'), Effect.ignore),
}
