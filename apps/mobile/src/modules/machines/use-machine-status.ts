import { skipToken, useQuery } from '@tanstack/react-query'

import type { MachinePairing } from '~/core/machine/pairings'
import type { MachineStatus } from '~/core/machine/status'
import { checkMachine, machineStatusKey } from '~/core/machine/status'
import { runtime } from '~/core/runtime'

const MACHINE_CHECK_INTERVAL = 10_000

export const useMachineStatus = (pairing: MachinePairing | null) =>
  useQuery<MachineStatus>({
    queryFn: pairing
      ? ({ signal }) => runtime.runPromise(checkMachine(pairing), { signal })
      : skipToken,
    queryKey: machineStatusKey(pairing),
    refetchInterval: MACHINE_CHECK_INTERVAL,
    staleTime: 0,
  }).data ?? null
