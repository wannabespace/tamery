import { machineKey, MIN_MACHINE_PROTOCOL } from '@tamery/shared/machine'
import { machineLink } from '@tamery/shared/machine-link'
import { readHello } from '@tamery/shared/machine-pairing'
import { toError } from '@tamery/shared/utils'
import { queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import { Effect, Option, Result } from 'effect'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
import { runtime } from '~/core/runtime/runtime'

import {
  isLoopbackUrl,
  machineCalls,
  parseMachineUrl,
  toMachineAddress,
} from './client'
import type { MachineInfo, MachineTrouble } from './errors'
import { MachineError, MachineForgotten } from './errors'
import type { MachinePairing } from './pairing'
import {
  clearMachinePairing,
  MACHINE_QUERY_KEY,
  machinePairings,
} from './pairing'

const MACHINE_CHECK_INTERVAL = 10_000

export type MachineStatus =
  | { info: MachineInfo; state: 'connected' }
  | MachineTrouble

const reported = new Set<'machine_outdated' | 'machine_unreachable'>()

const reportOnce = (event: 'machine_outdated' | 'machine_unreachable') => {
  if (!reported.has(event)) {
    reported.add(event)
    posthog.capture(event)
  }
}

/** WARN(security): Never include the machine's name: the UI shows it masked beside this. */
export const getMachineStatusMessage = (
  status: MachineStatus,
  isTeammate = false
) => {
  if (status.state === 'connected') {
    return 'Connected.'
  }
  if (status.state === 'outdated') {
    return 'Update the machine to run queries.'
  }
  if (status.reason === 'denied') {
    return 'This browser blocks Tamery from reaching it. Allow local network access for this site in the browser’s settings.'
  }
  return isTeammate
    ? 'Offline.'
    : 'Not running. Start `tamery machine` or the desktop app there.'
}

export const toStatus = (info: MachineInfo): MachineStatus => {
  if (info.protocol >= MIN_MACHINE_PROTOCOL) {
    return { info, state: 'connected' }
  }
  reportOnce('machine_outdated')
  return { info, state: 'outdated' }
}

const toUnreachable = Effect.fn(function* toUnreachable(
  pairing: MachinePairing
) {
  reportOnce('machine_unreachable')
  // WARN(engine): Electron answers every permission query `denied`, and its machine calls go through main, where no Local Network Access applies.
  const known =
    isLoopbackUrl(pairing.url) && !window.electron
      ? yield* Effect.firstSuccessOf(
          ['loopback-network', 'local-network'].map((name) =>
            Effect.tryPromise(() =>
              // WARN(cast): Neither name is a `PermissionName` in the DOM typings yet; a browser that does not know one rejects it.
              navigator.permissions.query({ name: name as PermissionName })
            )
          )
        ).pipe(Effect.option)
      : Option.none()
  const denied = Option.isSome(known) && known.value.state === 'denied'
  return {
    reason: denied ? 'denied' : 'stopped',
    state: 'unreachable',
  } satisfies MachineStatus
})

export const forget = (
  pairing: MachinePairing,
  message = pairing.teammateOf
    ? 'Its owner’s computer no longer lets this app in. Open the connection and connect again.'
    : `The machine on ${pairing.name} no longer knows this app. Connect again from Settings → Machines.`
) => {
  // WARN(race): A late answer for a pairing this browser already replaced must not clear the new one.
  if (machinePairings.get()[pairing.machineId]?.secret === pairing.secret) {
    clearMachinePairing(pairing)
    toast.error(message, { id: 'machine-forgotten' })
  }
  return new MachineForgotten({ message })
}

/** WARN(security): Only at its own address after a fresh `hello` proof, never over a link key it did not pin: the relay could swap the key and keep the secret. */
const revokeAtOwnAddress = Effect.fn(
  function* revokeAtOwnAddress(pairing: MachinePairing) {
    const nonce = machineKey.nonce()
    const hello = yield* machineCalls(
      toMachineAddress(pairing, null)
    ).GreetMachine({ browserId: pairing.browserId, nonce })
    const answer = readHello(hello, { nonce, secret: pairing.secret })
    if (answer === 'unproven') {
      return false
    }
    if (answer !== 'forgotten') {
      yield* machineCalls(
        toMachineAddress(pairing, pairing.secret)
      ).UnpairBrowser()
    }
    return true
  },
  Effect.orElseSucceed(() => false)
)

const forgetUnlinked = Effect.fn(function* forgetUnlinked(
  pairing: MachinePairing
) {
  const revoked = yield* revokeAtOwnAddress(pairing)
  const reconnect = pairing.teammateOf
    ? 'open the connection and connect again.'
    : 'connect again from Settings → Machines.'
  const reason =
    pairing.url === machineLink.origin(pairing.machineId)
      ? `This browser lost the key it keeps for ${pairing.teammateOf ? 'its owner’s computer' : `the machine on ${pairing.name}`}, as an older version of Tamery saved its pairing. Now`
      : `Tamery now reaches the machine on ${pairing.name} only through its end-to-end encrypted link. Update Tamery on that computer to the latest version, then`
  const kept =
    revoked || pairing.teammateOf
      ? ''
      : ' Until you run `tamery machine unpair-all` there, it still accepts this browser.'
  return yield* Effect.fail(forget(pairing, `${reason} ${reconnect}${kept}`))
})

const check = Effect.fn(function* check(pairing: MachinePairing) {
  // WARN(security): A pairing reached neither over the link nor at http://127.0.0.1 gets no status call: other computers reach a machine only over the link.
  if (!pairing.linkKey && parseMachineUrl(pairing.url) === null) {
    return yield* forgetUnlinked(pairing)
  }
  const nonce = machineKey.nonce()
  const hello = yield* Effect.result(
    machineCalls(toMachineAddress(pairing, null)).GreetMachine({
      browserId: pairing.browserId,
      nonce,
    })
  )
  if (Result.isFailure(hello)) {
    return yield* toUnreachable(pairing)
  }
  const { proof: _proof, ...info } = hello.success
  switch (readHello(hello.success, { nonce, secret: pairing.secret })) {
    case 'forgotten': {
      return yield* Effect.fail(forget(pairing))
    }
    case 'unproven': {
      return yield* toUnreachable(pairing)
    }
    default: {
      return toStatus(info)
    }
  }
})

export const statusQueryOptions = (pairing: MachinePairing | null) =>
  queryOptions({
    queryFn: pairing
      ? ({ signal }) => runtime.runPromise(check(pairing), { signal })
      : skipToken,
    queryKey: [MACHINE_QUERY_KEY, pairing?.browserId ?? null],
    refetchInterval: ({ state: { data } }) =>
      data?.state === 'unreachable' && data.reason === 'denied'
        ? false
        : MACHINE_CHECK_INTERVAL,
    refetchOnWindowFocus: 'always',
    staleTime: 0,
    throwOnError: false,
  })

export const useMachineStatus = (pairing: MachinePairing | null) =>
  useQuery(statusQueryOptions(pairing)).data ?? null

/** WARN(security): Ask `hello` on every call, never a cached answer: another process may hold the port now and must not get the secret. */
export const ensureConnected = Effect.fn(function* ensureConnected(
  pairing: MachinePairing
) {
  const status = yield* Effect.tryPromise({
    catch: toError,
    try: () => queryClient.query(statusQueryOptions(pairing)),
  })
  if (status.state !== 'connected') {
    return yield* new MachineError({
      isTeammate: !!pairing.teammateOf,
      machineName: pairing.name,
      message:
        pairing.teammateOf && status.state === 'unreachable'
          ? 'Its owner’s computer is offline.'
          : `${pairing.name}: ${getMachineStatusMessage(status)}`,
      status,
    })
  }
  return status.info
})
