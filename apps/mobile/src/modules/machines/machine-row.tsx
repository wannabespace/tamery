import { machineIdSchema } from '@tamery/shared/machine'
import { Effect } from 'effect'
import { Alert } from 'react-native'

import { machine } from '~/core/machine/machine'
import type { MachinePairing } from '~/core/machine/pairings'
import type { Machine } from '~/core/machine/sync'
import { runtime } from '~/core/runtime'
import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'

import { MachineStatusPill } from './machine-status-pill'
import { PairingCode } from './pairing-code'
import { useConnectMachine } from './use-connect-machine'

const offerToForget = (pairing: MachinePairing) =>
  Alert.alert(
    `${pairing.name} didn’t answer`,
    'It still accepts this iPhone. Disconnect again while Tamery runs there, or forget it here and run `tamery machine unpair-all` on that computer.',
    [
      { style: 'cancel', text: 'Keep' },
      {
        onPress: () => {
          void runtime.runPromise(machine.unpair(pairing))
        },
        style: 'destructive',
        text: 'Forget Here',
      },
    ]
  )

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
  let subtitle: string | undefined
  if (code !== null) {
    subtitle = 'Allow it there only if it shows this code:'
  } else if (isPending) {
    subtitle = 'Connecting…'
  }
  const disconnect = (paired: MachinePairing) =>
    Alert.alert(
      `Disconnect ${row.name}?`,
      'This iPhone stops reaching it, and the machine forgets this iPhone. Connections that run there stop opening here until you connect again.',
      [
        { style: 'cancel', text: 'Cancel' },
        {
          onPress: () => {
            void runtime.runPromise(
              machine
                .disconnect(paired)
                .pipe(
                  Effect.tap((revoked) =>
                    revoked
                      ? Effect.void
                      : Effect.sync(() => offerToForget(paired))
                  )
                )
            )
          },
          style: 'destructive',
          text: 'Disconnect',
        },
      ]
    )

  return (
    <>
      <ListRow
        accessory={isPending ? null : <MachineStatusPill pairing={pairing} />}
        disabled={isPending}
        leading={
          <Icon name="desktopcomputer" size={22} tone="mutedForeground" />
        }
        onPress={pairing ? () => disconnect(pairing) : connect}
        separated={separated && code === null}
        subtitle={subtitle}
        title={row.name}
      />
      {code === null ? null : <PairingCode code={code} />}
    </>
  )
}
