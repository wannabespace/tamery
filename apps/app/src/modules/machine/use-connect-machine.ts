import type { MachineId } from '@tamery/shared/machine'
import { useIsMutating, useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

import {
  connectMachineMutation,
  getPairingCode,
  startPairing,
} from './connect-machine'

export const useConnectMachine = ({
  machineId,
  urls,
}: {
  machineId: MachineId
  urls: readonly string[]
}) => {
  const options = connectMachineMutation(machineId, urls)
  const isPending = useIsMutating({ mutationKey: options.mutationKey }) > 0
  const {
    error,
    isPending: isOwn,
    mutate,
    variables,
  } = useMutation({
    ...options,
    onSuccess: () => toast.success('Machine connected'),
  })
  return {
    code: isOwn && variables ? getPairingCode(variables) : null,
    connect: async () => mutate(await startPairing(machineId)),
    error,
    isPending,
  }
}
