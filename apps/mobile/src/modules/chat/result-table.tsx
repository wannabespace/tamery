import type { ChatTools } from '@tamery/ai/tools'
import { ScrollView, StyleSheet, View } from 'react-native'

import { Text } from '~/ui/text'
import { space, useTheme } from '~/ui/theme'

type ResultSets = ChatTools['query']['output']

const MAX_ROWS = 20
const MAX_COLUMN_WIDTH = 160

const cellText = (value: unknown) =>
  typeof value === 'string' ? value : JSON.stringify(value)

const Column = ({ name, values }: { name: string; values: unknown[] }) => {
  const { colors } = useTheme()
  const filled = values.filter((value) => value !== null)
  const isNumeric =
    filled.length > 0 && filled.every((value) => typeof value === 'number')
  const cell = {
    alignItems: isNumeric ? ('flex-end' as const) : ('flex-start' as const),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  }

  return (
    <View style={{ maxWidth: isNumeric ? undefined : MAX_COLUMN_WIDTH }}>
      <View style={{ ...cell, borderTopWidth: 0 }}>
        <Text
          numberOfLines={1}
          size="xs"
          tone="mutedForeground"
          weight="medium"
        >
          {name}
        </Text>
      </View>
      {values.map((value, index) => (
        <View key={index} style={cell}>
          <Text
            mono={isNumeric || value === null}
            numberOfLines={1}
            numeric
            size="xs"
            tone={value === null ? 'mutedForeground' : 'foreground'}
          >
            {value === null ? 'NULL' : cellText(value)}
          </Text>
        </View>
      ))}
    </View>
  )
}

export const ResultTable = ({ sets }: { sets: ResultSets }) => {
  const { colors } = useTheme()
  const [set] = sets
  if (!set) {
    return null
  }
  if (set.columns.length === 0) {
    return (
      <Text size="xs" tone="mutedForeground">
        {set.affectedRows === null
          ? 'Done'
          : `${set.affectedRows} ${set.affectedRows === 1 ? 'row' : 'rows'} affected`}
      </Text>
    )
  }
  const shown = set.rows.slice(0, MAX_ROWS)

  return (
    <View style={{ gap: space(3), marginHorizontal: -space(3) }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
        }}
      >
        {set.columns.map((column, index) => (
          <Column
            key={index}
            name={column}
            values={shown.map((row) => row[index] ?? null)}
          />
        ))}
      </ScrollView>
      <Text
        numeric
        size="xs"
        style={{ paddingHorizontal: space(3) }}
        tone="mutedForeground"
      >
        {set.rows.length} {set.rows.length === 1 ? 'row' : 'rows'}
        {set.rows.length > shown.length ? `, first ${shown.length} shown` : ''}
        {set.truncated ? ', more than the phone loads' : ''}
      </Text>
    </View>
  )
}
