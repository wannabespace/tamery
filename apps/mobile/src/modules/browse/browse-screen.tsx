import { getDialect } from '@tamery/shared/enums/connection-type'
import { Stack, router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { RefreshControl, View } from 'react-native'

import { posthog } from '~/core/analytics/posthog'
import { getListRelationsSql, groupBySchema } from '~/core/browse/relations'
import { canQuery } from '~/core/browse/statement'
import type { Availability } from '~/core/connection/availability'
import type { ConnectionString } from '~/core/connection/connection-strings'
import type { Connection } from '~/core/connection/sync'
import { ConnectionGate } from '~/modules/connections/connection-gate'
import { useConnection } from '~/modules/connections/use-connection'
import { useResources } from '~/modules/connections/use-resources'
import { FailureState } from '~/modules/results/failure-state'
import { EmptyState } from '~/ui/empty-state'
import { ListRow } from '~/ui/list-row'
import { ListSection } from '~/ui/list-section'
import { OfflineBanner } from '~/ui/offline-banner'
import { Screen } from '~/ui/screen'
import { Skeleton } from '~/ui/skeleton'
import { space } from '~/ui/theme'

import { DatabaseChip } from './database-chip'
import { RelationIcon } from './relation-icon'
import { useDatabase } from './use-database'
import { useRelations } from './use-relations'

const KIND_LABELS = {
  'materialized view': 'Materialized view',
  table: 'Table',
  view: 'View',
}

const openQuery = (id: string, database: string | null) =>
  router.push({
    params: { database: database ?? undefined, id },
    pathname: '/connection/[id]/query',
  })

const BrowseBody = ({
  availability,
  connection,
  string,
}: {
  availability: Availability
  connection: Connection
  string: ConnectionString | null
}) => {
  const { id, type } = connection
  const database = useDatabase(string, useResources(id))
  const [search, setSearch] = useState('')
  const sql = getListRelationsSql(getDialect(type))
  const { data, error, isFetching, isPending, refetch } = useRelations({
    connection,
    enabled: availability.status === 'ready' && sql !== null,
    resourceName: database.resourceName,
    sql: sql ?? '',
  })

  useEffect(() => {
    void posthog.capture('connection_opened', { db_type: type })
  }, [type])

  const needle = search.trim().toLowerCase()
  const matching = (data ?? []).filter(({ name }) =>
    name.toLowerCase().includes(needle)
  )

  let body = <Skeleton rows={5} />
  if (error) {
    body = <FailureState failure={error} onRetry={() => refetch()} />
  } else if (!isPending && matching.length === 0) {
    body = (
      <EmptyState
        description={
          needle
            ? 'No table or view matches your search.'
            : 'This database has no tables or views yet.'
        }
        icon="tablecells"
        title={needle ? 'No matches' : 'No tables'}
      />
    )
  } else if (!isPending) {
    body = (
      <View style={{ gap: space(5) }}>
        {groupBySchema(matching).map(([schema, relations]) => (
          <ListSection key={schema} title={schema}>
            {relations.map((relation, index) => (
              <ListRow
                accessibilityLabel={`${relation.name}, ${KIND_LABELS[relation.kind]}`}
                chevron
                key={relation.name}
                leading={<RelationIcon kind={relation.kind} />}
                onPress={() =>
                  router.push({
                    params: {
                      database: database.resourceName ?? undefined,
                      id,
                      kind: relation.kind,
                      schema: relation.schema,
                      table: relation.name,
                    },
                    pathname: '/connection/[id]/table',
                  })
                }
                separated={index < relations.length - 1}
                subtitle={
                  relation.kind === 'table'
                    ? undefined
                    : KIND_LABELS[relation.kind]
                }
                title={relation.name}
              />
            ))}
          </ListSection>
        ))}
      </View>
    )
  }

  return (
    <Screen
      contentContainerStyle={{ gap: space(4), padding: space(4) }}
      refreshControl={
        sql ? (
          <RefreshControl
            onRefresh={() => {
              void refetch()
            }}
            refreshing={isFetching && !isPending}
          />
        ) : undefined
      }
    >
      <Stack.Screen
        options={{
          headerLargeTitleEnabled: false,
          title: connection.name,
        }}
      />
      <Stack.Toolbar placement="right">
        {canQuery(type) ? (
          <Stack.Toolbar.Button
            icon="terminal"
            accessibilityLabel="Run a query"
            onPress={() => openQuery(id, database.resourceName)}
          />
        ) : null}
        <Stack.Toolbar.Button
          icon="info.circle"
          accessibilityLabel="Connection details"
          onPress={() =>
            router.push({
              params: { id },
              pathname: '/connection/[id]/details',
            })
          }
        />
      </Stack.Toolbar>
      {sql ? (
        <Stack.SearchBar
          hideWhenScrolling={false}
          onChangeText={(event) => setSearch(event.nativeEvent.text)}
          placeholder="Search tables"
        />
      ) : null}
      <OfflineBanner />
      <ConnectionGate availability={availability} connectionId={id}>
        {sql ? (
          <>
            {database.choices.length > 1 ? (
              <DatabaseChip
                name={database.resourceName ?? 'Default'}
                onPress={() => database.pick()}
              />
            ) : null}
            {body}
          </>
        ) : (
          <EmptyState
            action={
              canQuery(type)
                ? {
                    label: 'Run a query',
                    onPress: () => openQuery(id, database.resourceName),
                  }
                : undefined
            }
            description={
              canQuery(type)
                ? 'Browsing tables is not on iPhone for this engine yet. You can still run a query.'
                : 'Browsing this engine is not on iPhone yet. Open it on your computer.'
            }
            icon="tablecells"
            title="Tables are not available yet"
          />
        )}
      </ConnectionGate>
    </Screen>
  )
}

export const BrowseScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { availability, connection, string } = useConnection(id)

  if (!connection || !availability) {
    return (
      <Screen>
        <EmptyState
          description="It may have been removed from this workspace."
          icon="questionmark.circle"
          title="Connection not found"
        />
      </Screen>
    )
  }

  return (
    <BrowseBody
      availability={availability}
      connection={connection}
      string={string}
    />
  )
}
