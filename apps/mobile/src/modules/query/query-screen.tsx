import { getDialect } from '@tamery/shared/enums/connection-type'
import { plural } from '@tamery/shared/utils'
import { Stack } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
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
                    {plural(set.rows.length, 'row')} ·{' '}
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
              <GlassButton compact label="Stop" onPress={stop} />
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
