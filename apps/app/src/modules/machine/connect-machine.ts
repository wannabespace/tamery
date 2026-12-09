import { challenge } from '@tamery/shared/auth/challenge'
import type { MachineId } from '@tamery/shared/machine'
import { machineKey } from '@tamery/shared/machine'
import { mutationOptions } from '@tanstack/react-query'
import { toast } from 'sonner'

import { queryClient } from '~/core/api/query-client'
import { getCollections } from '~/core/collections'
import { machine } from '~/core/runtime/machine/machine'
import type { RunsOn } from '~/core/runtime/machine/pairing'
import { getMachineRouteById } from '~/core/runtime/machine/pairing'
import { runtime } from '~/core/runtime/runtime'

export const connectMachineMutation = (
  machineId: MachineId,
  urls: readonly string[]
) =>
  mutationOptions({
    meta: { event: 'machine_paired' },
    mutationFn: (browserNonce: string) =>
      runtime.runPromise(machine.pair({ browserNonce, machineId, urls })),
    mutationKey: ['connect-machine', machineId],
  })

// WARN(contract): Call only from the user's own pick in Runs on: contacting the machine can raise a Local Network Access prompt.
export const connectPickedMachine = (runsOn: RunsOn) => {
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
  const browserNonce = machineKey.nonce()
  toast.promise(
    queryClient
      .getMutationCache()
      .build(queryClient, mutation)
      .execute(browserNonce),
    {
      error: (error: Error) => error.message,
      loading: `Allow this app on that computer only if it shows ${challenge.getUserCode(browserNonce)}.`,
      success: 'Machine connected',
    }
  )
}
