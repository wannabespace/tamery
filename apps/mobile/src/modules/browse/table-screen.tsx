import { getDialect } from '@tamery/shared/enums/connection-type'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { posthog } from '~/core/analytics/posthog'
import { TABLE_PAGE_SIZE } from '~/core/browse/relations'
import type { Relation } from '~/core/browse/relations'
import { isPhoneDialect } from '~/core/connection/availability'
import type { PhoneDialect } from '~/core/connection/availability'
import type { Connection } from '~/core/connection/sync'
import { ConnectionGate } from '~/modules/connections/connection-gate'
import { useConnection } from '~/modules/connections/use-connection'
import { FailureState } from '~/modules/results/failure-state'
import { PAGE_BAR_HEIGHT, PageBar } from '~/modules/results/page-bar'
import { ResultGrid } from '~/modules/results/result-grid'
import { EmptyState } from '~/ui/empty-state'
import { OfflineBanner } from '~/ui/offline-banner'
import { Screen } from '~/ui/screen'
import { space, useTheme } from '~/ui/theme'

import { useTablePage } from './use-table-page'

const TableBody = ({
  connection,
  dialect,
  relation,
  resourceName,
}: {
  connection: Connection
  dialect: PhoneDialect
  relation: Relation
  resourceName: string | null
}) => {
  const [page, setPage] = useState(0)
  const { colors } = useTheme()
  const { data, error, isFetching, refetch } = useTablePage({
    connection,
    dialect,
    page,
    relation,
    resourceName,
  })

  useEffect(() => {
    void posthog.capture('table_opened', {
      db_type: connection.type,
      kind: relation.kind,
    })
  }, [connection.type, relation.kind])

  const go = (next: number) => {
    setPage(next)
    void posthog.capture('table_page_changed', {
      direction: next > page ? 'next' : 'previous',
    })
  }

  let body = (
    <View style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}>
      <ActivityIndicator color={colors.mutedForeground} />
    </View>
  )
  if (error) {
    body = <FailureState failure={error} onRetry={() => refetch()} />
  } else if (data && data.rows.length === 0) {
    body = (
      <EmptyState
        description={
          page === 0 ? 'This table has no rows yet.' : 'There are no more rows.'
        }
        icon="tablecells"
        title="No rows"
      />
    )
  } else if (data) {
    body = (
      <ResultGrid
        bottomInset={PAGE_BAR_HEIGHT}
        columns={data.columns}
        rows={data.rows}
      />
    )
  }

  return (
    <View style={{ backgroundColor: colors.body, flex: 1 }}>
      <Stack.Screen
        options={{
          headerLargeTitleEnabled: false,
          headerTransparent: false,
          title: relation.name,
        }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          accessibilityLabel="Refresh"
          disabled={isFetching}
          icon="arrow.clockwise"
          onPress={() => {
            void refetch()
          }}
        />
      </Stack.Toolbar>
      <View style={{ paddingHorizontal: space(4), paddingTop: space(2) }}>
        <OfflineBanner />
      </View>
      {body}
      {data && data.rows.length > 0 ? (
        <PageBar
          hasNext={data.hasNext && !isFetching}
          label={`Rows ${page * TABLE_PAGE_SIZE + 1}–${page * TABLE_PAGE_SIZE + data.rows.length}`}
          onNext={() => go(page + 1)}
          onPrevious={() => go(page - 1)}
          page={page}
        />
      ) : null}
    </View>
  )
}

export const TableScreen = () => {
  const { database, id, kind, schema, table } = useLocalSearchParams<{
    database?: string
    id: string
    kind?: Relation['kind']
    schema: string
    table: string
  }>()
  const { availability, connection } = useConnection(id)
  const dialect = connection ? getDialect(connection.type) : null

  if (!connection || !availability || !dialect) {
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
    <ConnectionGate availability={availability} connectionId={id}>
      {isPhoneDialect(dialect) ? (
        <TableBody
          connection={connection}
          dialect={dialect}
          relation={{ kind: kind ?? 'table', name: table, schema }}
          resourceName={database ?? null}
        />
      ) : (
        <EmptyState
          description="Browsing this engine is not on iPhone yet. Open it on your computer."
          icon="tablecells"
          title="Tables are not available yet"
        />
      )}
    </ConnectionGate>
  )
}
