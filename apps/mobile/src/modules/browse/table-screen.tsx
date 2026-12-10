import { getDialect } from '@tamery/shared/enums/connection-type'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { posthog } from '~/core/analytics/posthog'
import type { Relation } from '~/core/browse/relations'
import type { Sort } from '~/core/browse/rows'
import { isPhoneDialect } from '~/core/connection/availability'
import type { PhoneDialect } from '~/core/connection/availability'
import type { Connection } from '~/core/connection/sync'
import { ConnectionGate } from '~/modules/connections/connection-gate'
import { useConnection } from '~/modules/connections/use-connection'
import { FailureState } from '~/modules/results/failure-state'
import { ResultGrid } from '~/modules/results/result-grid'
import { EmptyState } from '~/ui/empty-state'
import { Pinwheel } from '~/ui/logo'
import { OfflineBanner } from '~/ui/offline-banner'
import { Press } from '~/ui/press'
import { Screen } from '~/ui/screen'
import { Text } from '~/ui/text'
import { maxFontScale, space, useTheme } from '~/ui/theme'

import { FilterBar } from './filter-bar'
import { openFilter, updateTableView, useTableView } from './table-view'
import { useTableRows } from './use-table-rows'

const nextSort = (sort: Sort | null, column: string): Sort | null => {
  if (sort?.column !== column) {
    return { column, direction: 'ASC' }
  }
  return sort.direction === 'ASC' ? { column, direction: 'DESC' } : null
}

const ListEnd = ({
  capped,
  count,
  hasMore,
  moreFailed,
  onFilter,
  onRetry,
}: {
  capped: boolean
  count: number
  hasMore: boolean
  moreFailed: boolean
  onFilter: () => void
  onRetry: () => void
}) => {
  const rows = `${count.toLocaleString('en-US')} ${count === 1 ? 'row' : 'rows'}`
  let message = rows
  let action: { label: string; onPress: () => void } | null = null
  if (moreFailed) {
    message = "Couldn't load more rows."
    action = { label: 'Try again', onPress: onRetry }
  } else if (capped) {
    message = `Showing the first ${rows}. Filter to narrow them down.`
    action = { label: 'Add filter', onPress: onFilter }
  } else if (hasMore) {
    return (
      <View
        accessibilityLabel="Loading more rows"
        style={{ alignItems: 'center', paddingVertical: space(5) }}
      >
        <ActivityIndicator />
      </View>
    )
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        alignItems: 'center',
        gap: space(2),
        paddingHorizontal: space(6),
        paddingVertical: space(5),
      }}
    >
      <Text
        maxFontSizeMultiplier={maxFontScale.data}
        numeric
        size="xs"
        style={{ textAlign: 'center' }}
        tone="mutedForeground"
      >
        {message}
      </Text>
      {action ? (
        <Press
          accessibilityRole="button"
          hitSlop={space(2)}
          onPress={() => action.onPress()}
        >
          <Text
            maxFontSizeMultiplier={maxFontScale.data}
            size="sm"
            tone="primary"
            weight="medium"
          >
            {action.label}
          </Text>
        </Press>
      ) : null}
    </View>
  )
}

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
  const { colors } = useTheme()
  const viewKey = JSON.stringify([
    connection.id,
    resourceName,
    relation.schema,
    relation.name,
  ])
  const view = useTableView(viewKey)
  const rows = useTableRows({
    connection,
    dialect,
    relation,
    resourceName,
    view,
  })
  const { loaded } = rows
  const columns =
    rows.columns.length > 0
      ? rows.columns
      : (loaded?.columns ?? []).map((name) => ({ name, type: '' }))
  const filtered = view.conditions.length > 0

  useEffect(() => {
    void posthog.capture('table_opened', {
      db_type: connection.type,
      kind: relation.kind,
    })
  }, [connection.type, relation.kind])

  const filter = () => openFilter({ columns, dialect, viewKey })
  const clear = () => {
    void posthog.capture('table_filters_cleared', {
      count: view.conditions.length,
    })
    updateTableView(viewKey, (current) => ({ ...current, conditions: [] }))
  }
  const sortBy = (column: string) => {
    const sort = nextSort(view.sort, column)
    void posthog.capture('column_sort_cycled', {
      order: sort?.direction ?? 'none',
    })
    updateTableView(viewKey, (current) => ({ ...current, sort }))
  }

  let body = (
    <View style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}>
      <Pinwheel size={40} />
    </View>
  )
  if (rows.error) {
    body = <FailureState failure={rows.error} onRetry={() => rows.retry()} />
  } else if (loaded && loaded.rows.length === 0) {
    body = filtered ? (
      <EmptyState
        action={{ label: 'Clear filters', onPress: clear }}
        description="No rows match these filters."
        icon="line.3.horizontal.decrease.circle"
        title="No matching rows"
      />
    ) : (
      <EmptyState
        description="This table has no rows yet."
        icon="tablecells"
        title="No rows"
      />
    )
  } else if (loaded) {
    body = (
      <ResultGrid
        bottomInset={space(16)}
        columns={loaded.columns}
        dimmed={rows.isPlaceholder}
        footer={
          <ListEnd
            capped={loaded.capped}
            count={loaded.rows.length}
            hasMore={rows.hasMore}
            moreFailed={rows.moreFailed}
            onFilter={filter}
            onRetry={() => {
              void rows.retryMore()
            }}
          />
        }
        key={JSON.stringify(view)}
        onEndReached={() => rows.fetchNextPage()}
        onRefresh={() => rows.refresh()}
        onSort={sortBy}
        restoreKey={`${viewKey}:${JSON.stringify(view)}`}
        rows={loaded.rows}
        sort={view.sort}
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
          accessibilityLabel={
            filtered ? `Filter, ${view.conditions.length} active` : 'Filter'
          }
          disabled={columns.length === 0}
          icon={
            filtered
              ? 'line.3.horizontal.decrease.circle.fill'
              : 'line.3.horizontal.decrease.circle'
          }
          onPress={filter}
        />
      </Stack.Toolbar>
      <View style={{ paddingHorizontal: space(4), paddingTop: space(2) }}>
        <OfflineBanner />
      </View>
      {filtered ? (
        <FilterBar
          conditions={view.conditions}
          onClear={clear}
          onRemove={(index) => {
            void posthog.capture('table_filter_removed', {
              operator: view.conditions[index]?.operator ?? null,
            })
            updateTableView(viewKey, (current) => ({
              ...current,
              conditions: current.conditions.filter(
                (_, position) => position !== index
              ),
            }))
          }}
        />
      ) : null}
      {body}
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
