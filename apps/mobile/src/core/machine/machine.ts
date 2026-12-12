import { Unauthorized } from '@tamery/shared/errors/http'
import { PairingFailed } from '@tamery/shared/errors/machine'
import type { MachineId } from '@tamery/shared/machine'
import {
  MACHINE_INSTALL_COMMANDS,
  MIN_MACHINE_PROTOCOL,
} from '@tamery/shared/machine'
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
import type { MachineStatus } from './status'
import {
  checkMachine,
  ensureConnected,
  forget,
  machineStatusKey,
} from './status'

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

/** WARN(security): Proof first, but no protocol minimum: a machine that proves it holds this secret may revoke it, whatever version it runs. */
const revoke = Effect.fn(function* revoke(pairing: MachinePairing) {
  const status = yield* checkMachine(pairing)
  if (status.state === 'forgotten') {
    return true
  }
  if (status.state === 'unreachable') {
    return false
  }
  return yield* machineCall(toAddress(pairing, pairing.secret), (client) =>
    client.UnpairBrowser()
  ).pipe(
    Effect.as(true),
    Effect.catchCause(() => Effect.succeed(false))
  )
})

const unpair = Effect.fn(function* unpair(
  pairing: MachinePairing,
  { keepUnrevoked }: { keepUnrevoked: boolean }
) {
  const revoked = yield* revoke(pairing)
  if (!revoked && keepUnrevoked) {
    return false
  }
  yield* clearPairing(pairing)
  queryClient.removeQueries({ queryKey: machineStatusKey(pairing) })
  void posthog.capture('machine_unpaired', { revoked })
  return revoked
})

export const machine = {
  /** WARN(security): Only over the link: an iPhone has no machine at 127.0.0.1, and the link is sealed to the key Tamery lists for it. */
  pair: Effect.fn(function* pair({
    confirmCode,
    isListed,
    machineId,
    onCode,
  }: {
    confirmCode: (question: {
      code: string
      name: string
    }) => Effect.Effect<boolean>
    isListed: () => boolean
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
    if (!listed?.publicKey) {
      return yield* new PairingFailed({
        message:
          'This iPhone reaches a machine only through Tamery. Update Tamery on that computer and keep it open, then try again.',
      })
    }
    const link = { key: listed.publicKey, machineId }
    const revokeIssued = (secret: string) =>
      machineCall(toAddress(link, secret), (client) => client.UnpairBrowser())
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
      identify: (attestation) => api.IdentifyMachineAttestation(attestation),
      label: 'Tamery on iPhone',
      link,
      machineId,
      onCode,
      owner: null,
      revoke: revokeIssued,
      url: machineLink.origin(machineId),
      userId: user.id,
    })
    const pairing: MachinePairing = {
      ...paired,
      key: link.key,
      machineId,
      name: info.name,
    }
    yield* Effect.gen(function* keepPairing() {
      if (info.protocol < MIN_MACHINE_PROTOCOL) {
        return yield* new PairingFailed({
          message: `${info.name} runs an older Tamery. Update it there with \`${MACHINE_INSTALL_COMMANDS[info.installer]}\`, then connect again.`,
        })
      }
      const replaced = machinePairings.get()[machineId]
      if (replaced) {
        yield* unpair(replaced, { keepUnrevoked: false })
      }
      const saved = yield* savePairing(
        pairing,
        () => sessionUser.get()?.id === user.id && isListed()
      )
      if (!saved) {
        return yield* new PairingFailed({
          message:
            'You signed out, or the machine was removed from your account, while it was connecting.',
        })
      }
    }).pipe(
      Effect.onError(() => Effect.ignoreCause(revokeIssued(paired.secret)))
    )
    queryClient.setQueryData(machineStatusKey(pairing), {
      state: 'connected',
    } satisfies MachineStatus)
    return pairing
  }),
  /** WARN(security): Revokes the secret on the machine before forgetting it here; one the machine did not confirm stays, so the user can retry. */
  disconnect: (pairing: MachinePairing) =>
    unpair(pairing, { keepUnrevoked: true }),
  unpair: (pairing: MachinePairing) =>
    unpair(pairing, { keepUnrevoked: false }),
  /** WARN(security): Gives up after seconds, so signing out never waits on an offline machine; `forgetPairings` then drops what is left. */
  revokeAll: Effect.suspend(() =>
    Effect.forEach(
      Object.values(machinePairings.get()),
      (pairing) => unpair(pairing, { keepUnrevoked: false }),
      { concurrency: 'unbounded', discard: true }
    )
  ).pipe(Effect.timeout('5 seconds'), Effect.ignore),
}
