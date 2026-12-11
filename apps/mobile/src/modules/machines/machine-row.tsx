import { machineIdSchema } from '@tamery/shared/machine'
import { Alert } from 'react-native'

import { machine } from '~/core/machine/machine'
import type { MachinePairing } from '~/core/machine/pairings'
import type { Machine } from '~/core/machine/sync'
import { runtime } from '~/core/runtime'
import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'

import { MachineStatusPill } from './machine-status-pill'
import { useConnectMachine } from './use-connect-machine'

export const MachineRow = ({
  pairing,
  row,
  separated,
}: {
  pairing: MachinePairing | null
  row: Machine
  separated: boolean
}) => {
  const { code, connect, isPending } = useConnectMachine(
    machineIdSchema.parse(row.id)
  )
  const waiting = code
    ? `Allow it there only if it shows ${code}`
    : 'Connecting…'
  const disconnect = () =>
    Alert.alert(
      `Disconnect ${row.name}?`,
      'This iPhone stops reaching it, and the machine forgets this iPhone. Connections that run there stop opening here until you connect again.',
      [
        { style: 'cancel', text: 'Cancel' },
        {
          onPress: () => {
            if (pairing) {
              void runtime.runPromise(machine.unpair(pairing))
            }
          },
          style: 'destructive',
          text: 'Disconnect',
        },
      ]
    )

  return (
    <ListRow
      accessory={isPending ? null : <MachineStatusPill pairing={pairing} />}
      disabled={isPending}
      leading={<Icon name="desktopcomputer" size={22} tone="mutedForeground" />}
      monoSubtitle={code !== null}
      onPress={pairing ? disconnect : connect}
      separated={separated}
      subtitle={isPending ? waiting : undefined}
      title={row.name}
    />
  )
}
