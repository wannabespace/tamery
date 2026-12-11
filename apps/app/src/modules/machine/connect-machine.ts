import { challenge } from '@tamery/shared/auth/challenge'
import type { MachineId } from '@tamery/shared/machine'
import { machineKey } from '@tamery/shared/machine'
import { machineLink } from '@tamery/shared/machine-link'
import { toast } from 'sonner'

import { queryClient, trackMutation } from '~/core/api/query-client'
import { getSessionUser } from '~/core/auth/auth'
import { getCollections } from '~/core/collections'
import { machine } from '~/core/runtime/machine/machine'
import type { RunsOn } from '~/core/runtime/machine/pairing'
import { getMachineRouteById } from '~/core/runtime/machine/pairing'
import { runtime } from '~/core/runtime/runtime'

export interface PairingStart {
  browserNonce: string
  linkKey: string | null
  /** WARN(security): Set only for another member's machine, which must attest as this owner. */
  owner: { id: string; name: string } | null
}

export const startPairing = async (
  machineId: MachineId
): Promise<PairingStart> => {
  const [link, user] = await Promise.all([
    runtime.runPromise(machine.findLink(machineId)),
    getSessionUser(),
  ])
  return {
    browserNonce: machineKey.nonce(),
    linkKey: link?.publicKey ?? null,
    owner:
      link && link.ownerId !== user?.id
        ? { id: link.ownerId, name: link.ownerName }
        : null,
  }
}

export const getPairingCode = ({ browserNonce, linkKey }: PairingStart) =>
  linkKey
    ? machineLink.code(browserNonce, machineLink.decodeKey(linkKey))
    : challenge.getUserCode(browserNonce)

export const connectMachineMutation = (
  machineId: MachineId,
  urls: readonly string[]
) =>
  trackMutation(
    'machine_paired',
    ({ linkKey, owner }: PairingStart) => ({
      teammate: !!owner,
      transport: linkKey ? 'link' : 'address',
    }),
    {
      mutationFn: (start: PairingStart) =>
        runtime.runPromise(machine.pair({ ...start, machineId, urls })),
      mutationKey: ['connect-machine', machineId],
    }
  )

// WARN(contract): Call only from the user's own pick in Runs on: contacting the machine can raise a Local Network Access prompt.
export const connectPickedMachine = async (runsOn: RunsOn) => {
  const route = getMachineRouteById(runsOn)
  if (!route || route.pairing) {
    return
  }
  const mutation = connectMachineMutation(
    route.machineId,
    getCollections().machinesCollection.get(route.machineId)?.urls ?? []
  )
  const start = await startPairing(route.machineId)
  if (queryClient.isMutating({ mutationKey: mutation.mutationKey }) > 0) {
    return
  }
  toast.promise(
    queryClient.getMutationCache().build(queryClient, mutation).execute(start),
    {
      error: (error: Error) => error.message,
      loading: `Allow this app on that computer only if it shows ${getPairingCode(start)}.`,
      success: 'Machine connected',
    }
  )
}
