import { useMemo, useState } from 'react'
import {
  FlatList,
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { posthog } from '~/core/analytics/posthog'
import { getCell, getPreview } from '~/core/browse/cell'
import type { Cell } from '~/core/browse/cell'
import { Text } from '~/ui/text'
import { space, useTheme } from '~/ui/theme'
import type { ColorName } from '~/ui/theme'

import { CellSheet } from './cell-sheet'
import type { CellSelection } from './cell-sheet'

const FONT_SCALE = Math.min(PixelRatio.getFontScale(), 1.3)
const ROW_HEIGHT = Math.round(44 * FONT_SCALE)
const HEADER_HEIGHT = Math.round(36 * FONT_SCALE)
const MIN_COLUMN_WIDTH = 96
const MAX_COLUMN_WIDTH = 260
const CHARACTER_WIDTH = 8
const MEASURED_ROWS = 40
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/u
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu

type ColumnKind = 'boolean' | 'date' | 'json' | 'number' | 'text'

interface ResultGridProps {
  bottomInset?: number
  columns: string[]
  rows: unknown[][]
}

const isNumber = (value: unknown) =>
  typeof value === 'number' ||
  typeof value === 'bigint' ||
  (typeof value === 'string' && NUMBER.test(value))

const getColumnKind = (values: unknown[], cells: Cell[]): ColumnKind => {
  const filled = values.filter((value) => value !== null && value !== undefined)
  if (filled.length === 0) {
    return 'text'
  }
  if (filled.every((value) => typeof value === 'boolean')) {
    return 'boolean'
  }
  if (filled.every((value) => value instanceof Date)) {
    return 'date'
  }
  if (filled.every(isNumber)) {
    return 'number'
  }
  return cells.some(({ kind }) => kind === 'json') ? 'json' : 'text'
}

const measure = (columns: string[], rows: Cell[][]) =>
  columns.map((column, index) => {
    const longest = Math.max(
      column.length + 3,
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

const CellValue = ({
  cell,
  kind,
  raw,
}: {
  cell: Cell
  kind: ColumnKind
  raw: unknown
}) => {
  const { colors } = useTheme()
  const preview = getPreview(cell)

  if (cell.kind === 'null') {
    return (
      <Text
        maxFontSizeMultiplier={1.3}
        mono
        size="2xs"
        style={{ opacity: 0.6 }}
        tone="mutedForeground"
      >
        NULL
      </Text>
    )
  }
  if (typeof raw === 'boolean') {
    return (
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
        <View
          style={{
            backgroundColor: raw ? colors.success : colors.destructive,
            borderRadius: 4,
            height: 8,
            width: 8,
          }}
        />
        <Text maxFontSizeMultiplier={1.3} mono size="sm">
          {preview}
        </Text>
      </View>
    )
  }
  let tone: ColorName = 'foreground'
  let mono = true
  if (kind === 'date' || cell.kind === 'binary' || UUID.test(preview)) {
    tone = 'mutedForeground'
  } else if (kind === 'text') {
    mono = false
  }

  return (
    <Text
      maxFontSizeMultiplier={1.3}
      mono={mono}
      numberOfLines={1}
      numeric
      size={mono ? 'xs' : 'sm'}
      style={{ textAlign: kind === 'number' ? 'right' : 'left' }}
      tone={tone}
    >
      {preview}
    </Text>
  )
}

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
  const kinds = useMemo(
    () =>
      columns.map((_, index) =>
        getColumnKind(
          rows.slice(0, MEASURED_ROWS).map((row) => row[index]),
          cells.slice(0, MEASURED_ROWS).map((row) => row[index] as Cell)
        )
      ),
    [cells, columns, rows]
  )
  const [selection, setSelection] = useState<CellSelection | null>(null)
  const { width: screenWidth } = useWindowDimensions()
  const measured = useMemo(() => measure(columns, cells), [cells, columns])
  const measuredTotal = measured.reduce((sum, width) => sum + width, 0)
  const stretch = Math.max(1, screenWidth / Math.max(measuredTotal, 1))
  const widths = measured.map((width) => width * stretch)
  const total = measuredTotal * stretch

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
              borderBottomWidth: StyleSheet.hairlineWidth,
              flexDirection: 'row',
              height: HEADER_HEIGHT,
            }}
          >
            {columns.map((column, index) => (
              <View
                key={`${column}:${index}`}
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent:
                    kinds[index] === 'number' ? 'flex-end' : 'flex-start',
                  paddingHorizontal: space(3),
                  width: widths[index],
                }}
              >
                <Text
                  maxFontSizeMultiplier={1.3}
                  numberOfLines={1}
                  size="xs"
                  style={{ flexShrink: 1 }}
                  tone="mutedForeground"
                  weight="medium"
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
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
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
                      void posthog.capture('cell_opened')
                    }}
                    style={({ pressed }) => ({
                      backgroundColor: pressed ? colors.accent : undefined,
                      justifyContent: 'center',
                      paddingHorizontal: space(3),
                      width: widths[index],
                    })}
                  >
                    <CellValue
                      cell={cell}
                      kind={kinds[index] ?? 'text'}
                      raw={rows[rowIndex]?.[index]}
                    />
                  </Pressable>
                ))}
              </View>
            )}
            windowSize={9}
          />
        </View>
      </ScrollView>
      {selection ? (
        <CellSheet onClose={() => setSelection(null)} selection={selection} />
      ) : null}
    </View>
  )
}
