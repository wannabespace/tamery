import type { ChatTools } from '@tamery/ai/tools'
import { ScrollView, StyleSheet, View } from 'react-native'

import { Text } from '~/ui/text'
import { radius, space, useTheme } from '~/ui/theme'

type ResultSets = ChatTools['query']['output']

const MAX_ROWS = 20
const MAX_CELL = 60

const cellText = (value: unknown) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > MAX_CELL ? `${text.slice(0, MAX_CELL)}…` : text
}

const CHARACTER_WIDTH = 7.5
const MIN_WIDTH = 64
const MAX_WIDTH = 200

const isNumber = (value: unknown) => typeof value === 'number'

const Cell = ({
  header,
  value,
  width,
}: {
  header?: boolean
  value: unknown
  width: number
}) => (
  <View
    style={{
      alignItems: isNumber(value) && !header ? 'flex-end' : 'flex-start',
      paddingHorizontal: space(2.5),
      paddingVertical: space(2),
      width,
    }}
  >
    <Text
      mono={isNumber(value) && !header}
      numberOfLines={isNumber(value) ? 1 : 2}
      numeric
      size="xs"
      tone={header || value === null ? 'mutedForeground' : 'foreground'}
      weight={header ? 'medium' : 'regular'}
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
  const widths = set.columns.map((column, index) =>
    Math.min(
      MAX_WIDTH,
      Math.max(
        MIN_WIDTH,
        (Math.max(
          column.length,
          ...shown.map((row) => cellText(row[index] ?? null).length)
        ) +
          3) *
          CHARACTER_WIDTH
      )
    )
  )

  return (
    <View style={{ gap: space(1.5) }}>
      <ScrollView
        horizontal
        style={{
          borderColor: colors.border,
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          flexGrow: 0,
        }}
      >
        <View>
          <View style={{ flexDirection: 'row' }}>
            {set.columns.map((column, index) => (
              <Cell
                header
                key={index}
                value={column}
                width={widths[index] ?? MIN_WIDTH}
              />
            ))}
          </View>
          {shown.map((row, rowIndex) => (
            <View
              key={rowIndex}
              style={{
                borderTopColor: colors.border,
                borderTopWidth: StyleSheet.hairlineWidth,
                flexDirection: 'row',
              }}
            >
              {set.columns.map((_, cellIndex) => (
                <Cell
                  key={cellIndex}
                  value={row[cellIndex] ?? null}
                  width={widths[cellIndex] ?? MIN_WIDTH}
                />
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
