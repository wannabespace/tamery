import { getDialect } from '@tamery/shared/enums/connection-type'
import { Stack, router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { RefreshControl } from 'react-native'

import { posthog } from '~/core/analytics/posthog'
import { getListRelationsSql, groupBySchema } from '~/core/browse/relations'
import { canQuery } from '~/core/browse/statement'
import type { Availability } from '~/core/connection/availability'
import type { ConnectionString } from '~/core/connection/connection-strings'
import type { Connection } from '~/core/connection/sync'
import { ConnectionGate } from '~/modules/connections/connection-gate'
import { ConnectionNotFound } from '~/modules/connections/connection-not-found'
import { useConnection } from '~/modules/connections/use-connection'
import { useResources } from '~/modules/connections/use-resources'
import { FailureState } from '~/modules/results/failure-state'
import { EmptyState } from '~/ui/empty-state'
import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'
import { GroupedList } from '~/ui/list-section'
import { OfflineBanner } from '~/ui/offline-banner'
import { PickerChip } from '~/ui/picker-chip'
import { Skeleton } from '~/ui/skeleton'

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

const NotBrowsable = ({
  onQuery,
  type,
}: {
  onQuery: () => void
  type: Connection['type']
}) =>
  canQuery(type) ? (
    <EmptyState
      action={{ label: 'Run a query', onPress: onQuery }}
      description="Browsing tables is not on iPhone for this engine yet. You can still run a query."
      icon="tablecells"
      title="Tables are not available yet"
    />
  ) : (
    <EmptyState
      description="Browsing this engine is not on iPhone yet. Open it on your computer."
      icon="tablecells"
      title="Tables are not available yet"
    />
  )

const NoRelations = ({ isSearching }: { isSearching: boolean }) => (
  <EmptyState
    description={
      isSearching
        ? 'No table or view matches your search.'
        : 'This database has no tables or views yet.'
    }
    icon="tablecells"
    title={isSearching ? 'No matches' : 'No tables'}
  />
)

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

  const isReady = availability.status === 'ready'
  useEffect(() => {
    if (isReady) {
      void posthog.capture('connection_opened', { db_type: type })
    }
  }, [isReady, type])

  const needle = search.trim().toLowerCase()
  const matching = (data ?? []).filter(({ name }) =>
    name.toLowerCase().includes(needle)
  )

  const isListed = availability.status === 'ready' && sql !== null
  let empty: ReactElement
  if (availability.status !== 'ready') {
    empty = (
      <ConnectionGate availability={availability} connectionId={id}>
        {null}
      </ConnectionGate>
    )
  } else if (!sql) {
    empty = (
      <NotBrowsable
        onQuery={() => openQuery(id, database.resourceName)}
        type={type}
      />
    )
  } else if (error) {
    empty = <FailureState failure={error} onRetry={() => refetch()} />
  } else if (isPending) {
    empty = <Skeleton rows={5} />
  } else {
    empty = <NoRelations isSearching={needle !== ''} />
  }

  return (
    <>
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
      <GroupedList
        empty={empty}
        header={
          <>
            <OfflineBanner />
            {isListed && database.choices.length > 1 ? (
              <PickerChip
                accessibilityLabel={`Database ${database.resourceName ?? 'Default'}`}
                label={database.resourceName ?? 'Default'}
                leading={
                  <Icon name="cylinder" size={16} tone="mutedForeground" />
                }
                onPress={() => database.pick()}
              />
            ) : null}
          </>
        }
        keyExtractor={(relation) => `${relation.schema}.${relation.name}`}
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
        renderRow={(relation, separated) => (
          <ListRow
            accessibilityLabel={`${relation.name}, ${KIND_LABELS[relation.kind]}`}
            chevron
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
            separated={separated}
            subtitle={
              relation.kind === 'table' ? undefined : KIND_LABELS[relation.kind]
            }
            title={relation.name}
          />
        )}
        sections={
          isListed && !error && !isPending
            ? groupBySchema(matching).map(([schema, relations]) => ({
                data: relations,
                key: schema,
                title: schema,
              }))
            : []
        }
      />
    </>
  )
}

export const BrowseScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { availability, connection, string } = useConnection(id)

  if (!connection || !availability) {
    return <ConnectionNotFound />
  }

  return (
    <BrowseBody
      availability={availability}
      connection={connection}
      string={string}
    />
  )
}
