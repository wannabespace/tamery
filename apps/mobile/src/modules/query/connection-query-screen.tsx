import { useLocalSearchParams } from 'expo-router'

import { canQuery } from '~/core/browse/statement'
import { useDatabase } from '~/modules/browse/use-database'
import { ConnectionGate } from '~/modules/connections/connection-gate'
import { useConnection } from '~/modules/connections/use-connection'
import { useResources } from '~/modules/connections/use-resources'
import { EmptyState } from '~/ui/empty-state'

import { QueryScreen } from './query-screen'

export const ConnectionQueryScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { availability, connection, string } = useConnection(id)
  const { resourceName } = useDatabase(string, useResources(id))

  if (!connection || !availability) {
    return (
      <EmptyState
        description="It may have been removed from this workspace."
        icon="questionmark.circle"
        title="Connection not found"
      />
    )
  }

  return (
    <ConnectionGate availability={availability} connectionId={id}>
      {canQuery(connection.type) ? (
        <QueryScreen
          connection={connection}
          initialSql=""
          resourceName={resourceName}
          source="editor"
          title="Query"
        />
      ) : (
        <EmptyState
          description="This engine does not run SQL. Open it on your computer."
          icon="terminal"
          title="Queries are not available yet"
        />
      )}
    </ConnectionGate>
  )
}
