import { SyncType } from '@tamery/shared/enums/sync-type'

import { EmptyState } from '~/ui/empty-state'
import { ListSection } from '~/ui/list-section'
import { Screen } from '~/ui/screen'
import { Skeleton } from '~/ui/skeleton'
import { space } from '~/ui/theme'

import { useFirstSync } from '../session/use-first-sync'
import { useWorkspaces } from '../workspace/use-workspaces'
import { WorkspaceChip } from '../workspace/workspace-chip'
import { ConnectionListRow } from './connection-list-row'
import { useConnectionRows } from './use-connection-rows'
import { useResolveConnections } from './use-resolve-connections'

export const ConnectionsScreen = () => {
  const { active } = useWorkspaces()
  const { rows } = useConnectionRows(active?.id ?? null)
  const synced = useFirstSync()
  useResolveConnections(rows.map(({ connection }) => connection))

  const hasMetadataOnly = rows.some(
    ({ connection }) =>
      connection.syncType === SyncType.CloudWithoutConnectionString
  )

  let body = <Skeleton rows={4} />
  if (rows.length > 0) {
    body = (
      <ListSection
        footer={
          hasMetadataOnly
            ? 'Metadata only connections sync their name, not their address. Enter the connection string on this iPhone to open one.'
            : undefined
        }
      >
        {rows.map(({ availability, connection, string }, index) => (
          <ConnectionListRow
            availability={availability}
            connection={connection}
            key={connection.id}
            separated={index < rows.length - 1}
            string={string}
          />
        ))}
      </ListSection>
    )
  } else if (synced) {
    body = (
      <EmptyState
        description="Connections you add in Tamery on your computer sync here and stay up to date."
        icon="cylinder.split.1x2"
        title={
          active ? `No connections in ${active.name}` : 'No connections yet'
        }
      />
    )
  }

  return (
    <Screen contentContainerStyle={{ gap: space(4), padding: space(4) }}>
      <WorkspaceChip />
      {body}
    </Screen>
  )
}
