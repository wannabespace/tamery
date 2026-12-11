import type { MachineId } from '@tamery/shared/machine'
import { useIsMutating, useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { queryClient } from '~/core/api/query-client'

import { connectMachineMutation } from './connect-machine'

export const useConnectMachine = ({
  machineId,
  urls,
}: {
  machineId: MachineId
  urls: readonly string[]
}) => {
  const options = connectMachineMutation(machineId, urls)
  const isPending = useIsMutating({ mutationKey: options.mutationKey }) > 0
  const [code, setCode] = useState<string | null>(null)
  const {
    error,
    isPending: isOwn,
    mutate,
  } = useMutation({
    ...options,
    onSuccess: () => toast.success('Machine connected'),
  })
  return {
    code: isOwn ? code : null,
    connect: () => {
      if (queryClient.isMutating({ mutationKey: options.mutationKey }) > 0) {
        return
      }
      setCode(null)
      mutate(setCode)
    },
    error,
    isPending,
  }
}
