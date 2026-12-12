import { machineKey } from '@tamery/shared/machine'
import { readHello } from '@tamery/shared/machine-pairing'
import { Effect, Result } from 'effect'

import { posthog } from '../analytics/posthog'
import { queryClient } from '../query-client'
import { machineCall, toAddress } from './client'
import { MachineUnreachable } from './errors'
import type { MachinePairing } from './pairings'
import { clearPairing } from './pairings'

export type MachineStatus =
  | { state: 'connected' }
  | { state: 'forgotten' }
  | { state: 'outdated' }
  | { message: string; state: 'unreachable' }

const reported = new Set<'machine_outdated' | 'machine_unreachable'>()

const reportOnce = (event: 'machine_outdated' | 'machine_unreachable') => {
  if (!reported.has(event)) {
    reported.add(event)
    void posthog.capture(event)
  }
}

const forgottenMessage = (pairing: MachinePairing) =>
  `The machine on ${pairing.name} no longer knows this iPhone. Connect again in Settings → Machines.`

export const forget = Effect.fn(function* forget(pairing: MachinePairing) {
  yield* clearPairing(pairing)
  return new MachineUnreachable({ message: forgottenMessage(pairing) })
})

export const checkMachine = Effect.fn(function* checkMachine(
  pairing: MachinePairing
) {
  const nonce = machineKey.nonce()
  const hello = yield* Effect.result(
    machineCall(toAddress(pairing, null), (client) =>
      client.GreetMachine({ browserId: pairing.browserId, nonce })
    )
  )
  if (Result.isFailure(hello)) {
    reportOnce('machine_unreachable')
    return {
      message: hello.failure.message,
      state: 'unreachable',
    } satisfies MachineStatus
  }
  switch (readHello(hello.success, { nonce, secret: pairing.secret })) {
    case 'forgotten': {
      yield* forget(pairing)
      return { state: 'forgotten' } satisfies MachineStatus
    }
    case 'unproven': {
      return {
        message:
          'The machine could not prove it is the one this iPhone paired with.',
        state: 'unreachable',
      } satisfies MachineStatus
    }
    case 'outdated': {
      reportOnce('machine_outdated')
      return { state: 'outdated' } satisfies MachineStatus
    }
    default: {
      return { state: 'connected' } satisfies MachineStatus
    }
  }
})

export const machineStatusKey = (pairing: MachinePairing | null) =>
  ['machine', pairing?.browserId ?? null] as const

/** WARN(security): A fresh `hello` before every paired call, never a cached answer: only a machine that proves it knows this secret gets it. */
export const ensureConnected = Effect.fn(function* ensureConnected(
  pairing: MachinePairing
) {
  const status = yield* checkMachine(pairing)
  queryClient.setQueryData(machineStatusKey(pairing), status)
  switch (status.state) {
    case 'connected': {
      return
    }
    case 'forgotten': {
      return yield* new MachineUnreachable({
        message: forgottenMessage(pairing),
      })
    }
    case 'outdated': {
      return yield* new MachineUnreachable({
        message: `${pairing.name}: Update Tamery on that computer to run queries there.`,
      })
    }
    default: {
      return yield* new MachineUnreachable({
        message: `${pairing.name}: ${status.message}`,
      })
    }
  }
})
