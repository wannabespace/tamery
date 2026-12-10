import { getDialect } from '@tamery/shared/enums/connection-type'
import { Stack } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Alert, Keyboard, View } from 'react-native'

import { checkStatement } from '~/core/browse/statement'
import type { Connection } from '~/core/connection/sync'
import { CodeField } from '~/ui/code-field'
import { GlassButton } from '~/ui/glass-button'
import { OfflineBanner } from '~/ui/offline-banner'
import { StatusPill } from '~/ui/status-pill'
import { Text } from '~/ui/text'
import { space, useTheme } from '~/ui/theme'

import { getShownSet, QueryResults } from './query-results'
import { useQueryRun } from './use-query-run'

interface QueryScreenProps {
  connection: Connection
  initialSql: string
  resourceName: string | null
  source: 'editor' | 'saved'
  title: string
}

export const QueryScreen = ({
  connection,
  initialSql,
  resourceName,
  source,
  title,
}: QueryScreenProps) => {
  const { colors } = useTheme()
  const dialect = getDialect(connection.type)
  const [sql, setSql] = useState(initialSql)
  const { data, error, lastRun, run, running, stop } = useQueryRun({
    connection,
    resourceName,
    source,
  })
  const set = getShownSet(data)
  const autoRun = useRef(
    source === 'saved' && checkStatement(dialect, initialSql).kind === 'read'
      ? initialSql
      : null
  )

  useEffect(() => {
    if (autoRun.current) {
      run({ readOnly: true, sql: autoRun.current })
    }
  }, [run])

  const start = (statement: string) => {
    Keyboard.dismiss()
    run({ readOnly: false, sql: statement })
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
        <CodeField
          accessibilityLabel="SQL"
          onChangeText={setSql}
          placeholder="SELECT * FROM …"
          value={sql}
        />
        {running ? (
          <GlassButton label="Stop" onPress={stop} />
        ) : (
          <GlassButton
            disabled={sql.trim() === ''}
            label="Run"
            onPress={() => submit(sql)}
            prominent
          />
        )}
        {data && !running && set && set.columns.length > 0 ? (
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: space(2),
            }}
          >
            <Text size="xs" tone="mutedForeground">
              {set.rows.length} {set.rows.length === 1 ? 'row' : 'rows'} ·{' '}
              {Math.round(data.duration)} ms
              {data.result.length > 1
                ? ` · last of ${data.result.length} results`
                : ''}
            </Text>
            {set.truncated ? (
              <StatusPill label="First rows only" tone="warning" />
            ) : null}
          </View>
        ) : null}
      </View>
      <QueryResults
        data={data}
        error={error}
        onRetry={() => {
          if (lastRun) {
            submit(lastRun.sql)
          }
        }}
        running={running}
      />
    </View>
  )
}
