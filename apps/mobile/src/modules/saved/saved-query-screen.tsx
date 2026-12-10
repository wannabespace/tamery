import { useLocalSearchParams } from 'expo-router'

import { canQuery } from '~/core/browse/statement'
import { ConnectionGate } from '~/modules/connections/connection-gate'
import { QueriesUnavailable } from '~/modules/query/queries-unavailable'
import { QueryScreen } from '~/modules/query/query-screen'
import { EmptyState } from '~/ui/empty-state'

import { useSavedQuery } from './use-saved-queries'

export const SavedQueryScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>()
  const saved = useSavedQuery(id)

  if (!saved) {
    return (
      <EmptyState
        description="It may have been deleted on another device."
        icon="bookmark.slash"
        title="Saved query not found"
      />
    )
  }

  const { availability, connection, query, resource } = saved

  return (
    <ConnectionGate availability={availability} connectionId={connection.id}>
      {canQuery(connection.type) ? (
        <QueryScreen
          connection={connection}
          initialSql={query.query}
          key={query.id}
          resourceName={resource.name}
          source="saved"
          title={query.name}
        />
      ) : (
        <QueriesUnavailable />
      )}
    </ConnectionGate>
  )
}
