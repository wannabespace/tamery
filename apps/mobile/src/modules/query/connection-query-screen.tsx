import { useLocalSearchParams } from 'expo-router'

import { canQuery } from '~/core/browse/statement'
import { useDatabase } from '~/modules/browse/use-database'
import { ConnectionGate } from '~/modules/connections/connection-gate'
import { ConnectionNotFound } from '~/modules/connections/connection-not-found'
import { useConnection } from '~/modules/connections/use-connection'
import { useResources } from '~/modules/connections/use-resources'

import { QueriesUnavailable } from './queries-unavailable'
import { QueryScreen } from './query-screen'

export const ConnectionQueryScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { availability, connection, defaultResourceName } = useConnection(id)
  const { resourceName } = useDatabase(defaultResourceName, useResources(id))

  if (!connection || !availability) {
    return <ConnectionNotFound />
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
        <QueriesUnavailable />
      )}
    </ConnectionGate>
  )
}
