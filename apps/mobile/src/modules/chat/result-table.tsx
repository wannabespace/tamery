import type { ChatTools } from '@tamery/ai/tools'
import { ScrollView, View } from 'react-native'

import { Text } from '~/ui/text'
import { radius, space, useTheme } from '~/ui/theme'

type ResultSets = ChatTools['query']['output']

const MAX_ROWS = 20
const MAX_CELL = 60

const cellText = (value: unknown) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > MAX_CELL ? `${text.slice(0, MAX_CELL)}…` : text
}

const Cell = ({ header, value }: { header?: boolean; value: unknown }) => (
  <View style={{ maxWidth: 200, minWidth: 80, padding: space(2) }}>
    <Text
      numberOfLines={2}
      size="xs"
      tone={value === null && !header ? 'mutedForeground' : 'foreground'}
      weight={header ? 'semibold' : 'regular'}
    >
      {value === null ? 'NULL' : cellText(value)}
    </Text>
  </View>
)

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
    <View style={{ gap: space(1.5) }}>
      <ScrollView
        horizontal
        style={{
          borderColor: colors.border,
          borderRadius: radius.xl,
          borderWidth: 1,
          flexGrow: 0,
        }}
      >
        <View>
          <View
            style={{ backgroundColor: colors.accent, flexDirection: 'row' }}
          >
            {set.columns.map((column, index) => (
              <Cell header key={index} value={column} />
            ))}
          </View>
          {shown.map((row, rowIndex) => (
            <View
              key={rowIndex}
              style={{
                borderTopColor: colors.border,
                borderTopWidth: 1,
                flexDirection: 'row',
              }}
            >
              {set.columns.map((_, cellIndex) => (
                <Cell key={cellIndex} value={row[cellIndex] ?? null} />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      <Text size="xs" tone="mutedForeground">
        {set.rows.length} {set.rows.length === 1 ? 'row' : 'rows'}
        {set.rows.length > shown.length ? `, first ${shown.length} shown` : ''}
        {set.truncated ? ', more than the phone loads' : ''}
      </Text>
    </View>
  )
}
