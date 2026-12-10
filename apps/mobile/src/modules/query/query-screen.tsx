import { getDialect } from '@tamery/shared/enums/connection-type'
import { useQueryClient } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { useState } from 'react'
import { Alert, Keyboard, StyleSheet, View } from 'react-native'

import { checkStatement } from '~/core/browse/statement'
import type { Connection } from '~/core/connection/sync'
import { CodeField } from '~/ui/code-field'
import { GlassButton } from '~/ui/glass-button'
import { OfflineBanner } from '~/ui/offline-banner'
import { StatusPill } from '~/ui/status-pill'
import { Text } from '~/ui/text'
import { radius, space, useTheme } from '~/ui/theme'

import { getShownSet, QueryResults } from './query-results'
import { useQueryRun } from './use-query-run'
import type { Run } from './use-query-run'

interface QueryScreenProps {
  connection: Connection
  initialSql: string
  resourceName: string | null
  source: 'editor' | 'saved'
  title: string
}

const newRun = (sql: string): Run => ({ nonce: Date.now(), sql })

export const QueryScreen = ({
  connection,
  initialSql,
  resourceName,
  source,
  title,
}: QueryScreenProps) => {
  const { colors } = useTheme()
  const dialect = getDialect(connection.type)
  const queryClient = useQueryClient()
  const [sql, setSql] = useState(initialSql)
  const [run, setRun] = useState<Run | null>(() =>
    source === 'saved' && checkStatement(dialect, initialSql).kind === 'read'
      ? newRun(initialSql)
      : null
  )
  const { data, error, fetchStatus, refetch } = useQueryRun({
    connection,
    resourceName,
    run,
    source,
  })
  const running = fetchStatus === 'fetching'
  const set = getShownSet(data)

  const start = (statement: string) => {
    Keyboard.dismiss()
    setRun(newRun(statement))
  }

  const submit = (statement: string) => {
    const check = checkStatement(dialect, statement)
    if (check.kind === 'read') {
      start(statement)
    } else if (check.kind === 'confirm') {
      const keywords = check.keywords.join(', ')
      Alert.alert(
        'Run this statement?',
        keywords
          ? `It contains ${keywords} and runs directly on ${connection.name}. It cannot be undone from this iPhone.`
          : `It is not a single read-only query, so it may change data on ${connection.name}.`,
        [
          { style: 'cancel', text: 'Cancel' },
          {
            onPress: () => start(statement),
            style: 'destructive',
            text: 'Run',
          },
        ]
      )
    }
  }

  return (
    <View style={{ backgroundColor: colors.body, flex: 1 }}>
      <Stack.Screen
        options={{
          headerLargeTitleEnabled: false,
          headerTransparent: false,
          title,
        }}
      />
      <View style={{ gap: space(3), padding: space(4) }}>
        <OfflineBanner />
        <View
          style={{
            backgroundColor: colors.background,
            borderColor: colors.border,
            borderRadius: radius['2xl'],
            borderWidth: StyleSheet.hairlineWidth,
          }}
        >
          <CodeField
            accessibilityLabel="SQL"
            onChangeText={setSql}
            placeholder="SELECT * FROM …"
            value={sql}
          />
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: space(3),
              padding: space(2),
              paddingLeft: space(4),
            }}
          >
            <View
              style={{
                alignItems: 'center',
                flex: 1,
                flexDirection: 'row',
                gap: space(2),
              }}
            >
              {data && !running && set && set.columns.length > 0 ? (
                <>
                  <Text
                    numberOfLines={1}
                    numeric
                    size="xs"
                    style={{ flexShrink: 1 }}
                    tone="mutedForeground"
                  >
                    {set.rows.length} {set.rows.length === 1 ? 'row' : 'rows'} ·{' '}
                    {Math.round(data.duration)} ms
                    {data.result.length > 1
                      ? ` · last of ${data.result.length}`
                      : ''}
                  </Text>
                  {set.truncated ? (
                    <StatusPill label="First rows only" tone="warning" />
                  ) : null}
                </>
              ) : null}
            </View>
            {running ? (
              <GlassButton
                compact
                label="Stop"
                onPress={() => queryClient.cancelQueries({ queryKey: ['run'] })}
              />
            ) : (
              <GlassButton
                compact
                disabled={sql.trim() === ''}
                label="Run"
                onPress={() => submit(sql)}
                prominent
              />
            )}
          </View>
        </View>
      </View>
      <QueryResults
        data={data}
        error={error}
        onRetry={() => refetch()}
        running={running}
      />
    </View>
  )
}
