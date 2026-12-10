import { router } from 'expo-router'

import type { Availability } from '~/core/connection/availability'
import { AVAILABILITY_LABELS } from '~/core/connection/availability'
import type { ConnectionString } from '~/core/connection/connection-strings'
import type { Connection } from '~/core/connection/sync'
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

const Badge = ({
  availability,
  connection,
}: Pick<ConnectionListRowProps, 'availability' | 'connection'>) => {
  if (availability.status !== 'ready') {
    return (
      <StatusPill
        label={AVAILABILITY_LABELS[availability.status].label}
        tone={TONES[availability.status]}
      />
    )
  }
  return connection.label ? (
    <StatusPill
      color={connection.color}
      label={connection.label}
      tone="mutedForeground"
    />
  ) : null
}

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
    badge={<Badge availability={availability} connection={connection} />}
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
