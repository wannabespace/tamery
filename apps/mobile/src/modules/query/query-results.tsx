import type { QueryExecuteResult } from '@tamery/connection/queries'
import type { ReactNode } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { FailureState } from '~/modules/results/failure-state'
import { ResultGrid } from '~/modules/results/result-grid'
import { EmptyState } from '~/ui/empty-state'
import { useTheme } from '~/ui/theme'

interface QueryResultsProps {
  data: QueryExecuteResult | undefined
  error: unknown
  onRetry: () => void
  running: boolean
}

export const getShownSet = (data: QueryExecuteResult | undefined) =>
  data?.result.findLast((set) => set.columns.length > 0) ??
  data?.result.at(-1) ??
  null

const Centered = ({ children }: { children: ReactNode }) => {
  const insets = useSafeAreaInsets()

  return (
    <ScrollView
      contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom }}
    >
      {children}
    </ScrollView>
  )
}

export const QueryResults = ({
  data,
  error,
  onRetry,
  running,
}: QueryResultsProps) => {
  const { colors } = useTheme()
  const set = getShownSet(data)

  if (running) {
    return (
      <View style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}>
        <ActivityIndicator color={colors.mutedForeground} />
      </View>
    )
  }
  if (error) {
    return (
      <Centered>
        <FailureState failure={error} onRetry={onRetry} />
      </Centered>
    )
  }
  if (!set) {
    return (
      <Centered>
        <EmptyState
          description="Results show up here. Reads run right away; a statement that changes data asks first."
          icon="play.circle"
          title="Run a query"
        />
      </Centered>
    )
  }
  if (set.columns.length === 0) {
    return (
      <Centered>
        <EmptyState
          description={
            set.affectedRows === null
              ? 'The statement ran and returned no rows.'
              : `${set.affectedRows} ${set.affectedRows === 1 ? 'row' : 'rows'} affected.`
          }
          icon="checkmark.circle"
          title="Done"
        />
      </Centered>
    )
  }
  if (set.rows.length === 0) {
    return (
      <Centered>
        <EmptyState
          description="The query ran and returned no rows."
          icon="tablecells"
          title="No rows"
        />
      </Centered>
    )
  }
  return <ResultGrid columns={set.columns} rows={set.rows} />
}
