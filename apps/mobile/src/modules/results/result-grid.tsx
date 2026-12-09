import { useMemo, useState } from 'react'
import {
  FlatList,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { posthog } from '~/core/analytics/posthog'
import { getCell, getPreview } from '~/core/browse/cell'
import type { Cell } from '~/core/browse/cell'
import { Text } from '~/ui/text'
import { fonts, space, textSizes, useTheme } from '~/ui/theme'

import { CellSheet } from './cell-sheet'
import type { CellSelection } from './cell-sheet'

const ROW_HEIGHT = 44
const MIN_COLUMN_WIDTH = 96
const MAX_COLUMN_WIDTH = 260
const CHARACTER_WIDTH = 8
const MEASURED_ROWS = 40

interface ResultGridProps {
  bottomInset?: number
  columns: string[]
  rows: unknown[][]
}

const measure = (columns: string[], rows: Cell[][]) =>
  columns.map((column, index) => {
    const longest = Math.max(
      column.length,
      ...rows
        .slice(0, MEASURED_ROWS)
        .map(
          (row) => getPreview(row[index] ?? { kind: 'null', text: '' }).length
        )
    )
    return Math.min(
      MAX_COLUMN_WIDTH,
      Math.max(MIN_COLUMN_WIDTH, longest * CHARACTER_WIDTH + space(6))
    )
  })

export const ResultGrid = ({
  bottomInset = 0,
  columns,
  rows,
}: ResultGridProps) => {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const cells = useMemo(
    () => rows.map((row) => columns.map((_, index) => getCell(row[index]))),
    [columns, rows]
  )
  const { width: screenWidth } = useWindowDimensions()
  const measured = useMemo(() => measure(columns, cells), [cells, columns])
  const measuredTotal = measured.reduce((sum, width) => sum + width, 0)
  const stretch = Math.max(1, screenWidth / Math.max(measuredTotal, 1))
  const widths = measured.map((width) => width * stretch)
  const total = measuredTotal * stretch
  const [selection, setSelection] = useState<CellSelection | null>(null)
  const [open, setOpen] = useState(false)

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ minWidth: '100%' }}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        <View style={{ width: Math.max(total, 1) }}>
          <View
            style={{
              backgroundColor: colors.background,
              borderBottomColor: colors.border,
              borderBottomWidth: 1,
              flexDirection: 'row',
            }}
          >
            {columns.map((column, index) => (
              <View
                key={`${column}:${index}`}
                style={{
                  justifyContent: 'center',
                  paddingHorizontal: space(3),
                  paddingVertical: space(2.5),
                  width: widths[index],
                }}
              >
                <Text
                  numberOfLines={1}
                  size="xs"
                  tone="mutedForeground"
                  weight="semibold"
                >
                  {column}
                </Text>
              </View>
            ))}
          </View>
          <FlatList
            contentContainerStyle={{
              paddingBottom: insets.bottom + bottomInset,
            }}
            data={cells}
            getItemLayout={(_, index) => ({
              index,
              length: ROW_HEIGHT,
              offset: ROW_HEIGHT * index,
            })}
            initialNumToRender={20}
            keyExtractor={(_, index) => String(index)}
            renderItem={({ index: rowIndex, item }) => (
              <View
                style={{
                  backgroundColor:
                    rowIndex % 2 === 0 ? colors.body : colors.background,
                  flexDirection: 'row',
                  height: ROW_HEIGHT,
                }}
              >
                {item.map((cell, index) => (
                  <Pressable
                    accessibilityLabel={`${columns[index]}, ${getPreview(cell)}`}
                    key={index}
                    onPress={() => {
                      setSelection({ cell, column: columns[index] ?? '' })
                      setOpen(true)
                      void posthog.capture('cell_opened')
                    }}
                    style={{
                      justifyContent: 'center',
                      paddingHorizontal: space(3),
                      width: widths[index],
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        ...textSizes.sm,
                        fontFamily:
                          cell.kind === 'text' ? fonts.regular : fonts.mono,
                      }}
                      tone={
                        cell.kind === 'null' ? 'mutedForeground' : 'foreground'
                      }
                    >
                      {getPreview(cell)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            windowSize={9}
          />
        </View>
      </ScrollView>
      <CellSheet
        onClose={() => setOpen(false)}
        open={open}
        selection={selection}
      />
    </View>
  )
}
