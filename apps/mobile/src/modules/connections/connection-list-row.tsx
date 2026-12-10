import { router } from 'expo-router'

import type { Availability } from '~/core/connection/availability'
import { AVAILABILITY_LABELS } from '~/core/connection/availability'
import type { ConnectionString } from '~/core/connection/connection-strings'
import type { Connection } from '~/core/connection/sync'
import { Chip } from '~/ui/chip'
import { ListRow } from '~/ui/list-row'
import { StatusPill } from '~/ui/status-pill'

import { EngineIcon } from './engine-icon'
import { getEngineLabel } from './engine-label'

const TONES = {
  'needs-password': 'warning',
  'needs-string': 'warning',
  ready: 'success',
  resolving: 'mutedForeground',
  unsupported: 'mutedForeground',
} as const

interface ConnectionListRowProps {
  availability: Availability
  connection: Connection
  separated: boolean
  string: ConnectionString | null
}

export const ConnectionListRow = ({
  availability,
  connection,
  separated,
  string,
}: ConnectionListRowProps) => (
  <ListRow
    accessory={
      connection.label ? (
        <Chip color={connection.color} label={connection.label} />
      ) : null
    }
    badge={
      availability.status === 'ready' ? null : (
        <StatusPill
          label={AVAILABILITY_LABELS[availability.status].label}
          tone={TONES[availability.status]}
        />
      )
    }
    chevron
    leading={
      <EngineIcon provider={connection.provider} type={connection.type} />
    }
    monoSubtitle={string !== null}
    onPress={() =>
      router.push({
        params: { id: connection.id },
        pathname:
          availability.status === 'ready'
            ? '/connection/[id]'
            : '/connection/[id]/details',
      })
    }
    separated={separated}
    subtitle={
      string?.displayUrl ?? getEngineLabel(connection.type, connection.provider)
    }
    title={connection.name}
  />
)
