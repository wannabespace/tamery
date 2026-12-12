import type { MachinePairing } from '~/core/machine/pairings'
import type { MachineStatus } from '~/core/machine/status'
import { StatusPill } from '~/ui/status-pill'

import { useMachineStatus } from './use-machine-status'

const PILLS: Record<
  MachineStatus['state'] | 'checking' | 'unpaired',
  { label: string; tone: 'mutedForeground' | 'success' | 'warning' }
> = {
  checking: { label: 'Checking', tone: 'mutedForeground' },
  connected: { label: 'Connected', tone: 'success' },
  forgotten: { label: 'Connect again', tone: 'warning' },
  outdated: { label: 'Update Tamery there', tone: 'warning' },
  unpaired: { label: 'Not connected', tone: 'mutedForeground' },
  unreachable: { label: 'Offline', tone: 'mutedForeground' },
}

export const MachineStatusPill = ({
  pairing,
}: {
  pairing: MachinePairing | null
}) => {
  const status = useMachineStatus(pairing)
  return (
    <StatusPill
      {...PILLS[pairing ? (status?.state ?? 'checking') : 'unpaired']}
    />
  )
}
