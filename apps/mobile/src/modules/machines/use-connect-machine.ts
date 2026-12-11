import type { MachineId } from '@tamery/shared/machine'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Alert } from 'react-native'

import { getCollections } from '~/core/collections'
import { machine } from '~/core/machine/machine'
import { runtime } from '~/core/runtime'

import { confirmPairingCode } from './confirm-pairing-code'

export const useConnectMachine = (machineId: MachineId) => {
  const [code, setCode] = useState<string | null>(null)
  const { isPending, mutate } = useMutation({
    meta: { event: 'machine_paired' },
    mutationFn: () =>
      runtime.runPromise(
        machine.pair({
          confirmCode: confirmPairingCode,
          isListed: () => getCollections().machinesCollection.has(machineId),
          machineId,
          onCode: setCode,
        })
      ),
    mutationKey: ['connect-machine', machineId],
    onError: (failure) =>
      Alert.alert("Couldn't connect the machine", failure.message),
    onSettled: () => setCode(null),
  })
  return {
    code,
    connect: () => {
      setCode(null)
      mutate()
    },
    isPending,
  }
}
