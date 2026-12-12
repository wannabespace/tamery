import type { MachineId } from '@tamery/shared/machine'
import { toast } from 'sonner'

import { queryClient, trackMutation } from '~/core/api/query-client'
import { getCollections } from '~/core/collections'
import { machine } from '~/core/runtime/machine/machine'
import type { RunsOn } from '~/core/runtime/machine/pairing'
import { getMachineRouteById } from '~/core/runtime/machine/pairing'
import { runtime } from '~/core/runtime/runtime'

export const connectMachineMutation = (
  machineId: MachineId,
  urls: readonly string[]
) =>
  trackMutation(
    'machine_paired',
    (_onCode: (code: string) => void, pairing) => ({
      teammate: !!pairing?.teammateOf,
      ...(pairing && { transport: pairing.linkKey ? 'link' : 'loopback' }),
    }),
    {
      mutationFn: (onCode: (code: string) => void) =>
        runtime.runPromise(machine.pair({ machineId, onCode, urls })),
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
  if (queryClient.isMutating({ mutationKey: mutation.mutationKey }) > 0) {
    return
  }
  const toastId = toast.loading('Connecting…')
  try {
    await queryClient
      .getMutationCache()
      .build(queryClient, mutation)
      .execute((code) => {
        toast.loading(
          `Allow this app on that computer only if it shows ${code}.`,
          { id: toastId }
        )
      })
    toast.success('Machine connected', { id: toastId })
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error), {
      id: toastId,
    })
  }
}
