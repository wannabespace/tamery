import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import {
  Animated,
  FlatList,
  PixelRatio,
  Pressable,
  RefreshControl,
  StyleSheet,
  useAnimatedValue,
  useWindowDimensions,
  View,
} from 'react-native'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { createStore } from 'seitu'

import { posthog } from '~/core/analytics/posthog'
import { getCell, getPreview } from '~/core/browse/cell'
import type { Cell } from '~/core/browse/cell'
import type { Sort } from '~/core/browse/rows'
import { Icon } from '~/ui/icon'
import { Text } from '~/ui/text'
import { maxFontScale, space, useTheme } from '~/ui/theme'
import type { ColorName } from '~/ui/theme'

import { openCell } from './cell-sheet'

const FONT_SCALE = Math.min(PixelRatio.getFontScale(), maxFontScale.data)
const ROW_HEIGHT = Math.round(44 * FONT_SCALE)
const HEADER_HEIGHT = Math.round(36 * FONT_SCALE)
const MIN_COLUMN_WIDTH = 96
const MAX_COLUMN_WIDTH = 260
const CHARACTER_WIDTH = 8.5 * FONT_SCALE
const MEASURED_ROWS = 40
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/u
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu

type ColumnKind = 'boolean' | 'date' | 'json' | 'number' | 'text'

interface ResultGridProps {
  bottomInset?: number
  columns: string[]
  dimmed?: boolean
  footer?: ReactNode
  onEndReached?: () => void
  onRefresh?: () => Promise<unknown>
  onSort?: (column: string) => void
  restoreKey?: string
  rows: unknown[][]
  sort?: Sort | null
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
        maxFontSizeMultiplier={maxFontScale.data}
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
        <Text maxFontSizeMultiplier={maxFontScale.data} mono size="sm">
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
      maxFontSizeMultiplier={maxFontScale.data}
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

const scrollOffsets = createStore<Record<string, { x: number; y: number }>>({})

const cellCache = new WeakMap<unknown[], Cell[]>()

const cellAt = (row: unknown[], index: number) => {
  let cells = cellCache.get(row)
  if (!cells) {
    cells = []
    cellCache.set(row, cells)
  }
  cells[index] ??= getCell(row[index])
  return cells[index]
}

const SORT_LABELS = { ASC: 'ascending', DESC: 'descending' }

const visibleColumns = (starts: number[], x: number, screenWidth: number) => {
  const first = Math.max(
    0,
    starts.findLastIndex((start) => start <= x - screenWidth)
  )
  const after = starts.findIndex((start) => start >= x + screenWidth * 2)
  return { first, last: after === -1 ? starts.length - 1 : after }
}

const HeaderCell = ({
  align,
  column,
  onSort,
  order,
  width,
}: {
  align: 'flex-end' | 'flex-start'
  column: string
  onSort?: (column: string) => void
  order?: Sort['direction']
  width: number
}) => {
  const { colors } = useTheme()
  const label = (
    <>
      <Text
        maxFontSizeMultiplier={maxFontScale.data}
        numberOfLines={1}
        size="xs"
        style={{ flexShrink: 1 }}
        tone={order ? 'foreground' : 'mutedForeground'}
        weight={order ? 'semibold' : 'medium'}
      >
        {column}
      </Text>
      {order ? (
        <Icon
          name={order === 'ASC' ? 'chevron.up' : 'chevron.down'}
          size={10}
          tone="primary"
        />
      ) : null}
    </>
  )
  const style = {
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    gap: space(1),
    height: HEADER_HEIGHT,
    justifyContent: align,
    paddingHorizontal: space(3),
    width,
  }
  if (!onSort) {
    return <View style={style}>{label}</View>
  }
  return (
    <Pressable
      accessibilityHint="Changes the sort order"
      accessibilityLabel={column}
      accessibilityRole="button"
      accessibilityValue={{
        text: order ? `Sorted ${SORT_LABELS[order]}` : 'Not sorted',
      }}
      onPress={() => onSort(column)}
      style={({ pressed }) => [
        style,
        pressed ? { backgroundColor: colors.accent } : null,
      ]}
    >
      {label}
    </Pressable>
  )
}

export const ResultGrid = ({
  bottomInset = 0,
  columns,
  dimmed,
  footer,
  onEndReached,
  onRefresh,
  onSort,
  restoreKey,
  rows,
  sort,
}: ResultGridProps) => {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const measuredRows = useMemo(
    () =>
      rows
        .slice(0, MEASURED_ROWS)
        .map((row) => columns.map((_, index) => cellAt(row, index))),
    [columns, rows]
  )
  const kinds = useMemo(
    () =>
      columns.map((_, index) =>
        getColumnKind(
          rows.slice(0, MEASURED_ROWS).map((row) => row[index]),
          measuredRows.map((row) => row[index] as Cell)
        )
      ),
    [columns, measuredRows, rows]
  )
  const { width: screenWidth } = useWindowDimensions()
  const measured = useMemo(
    () => measure(columns, measuredRows),
    [columns, measuredRows]
  )
  const measuredTotal = measured.reduce((sum, width) => sum + width, 0)
  const stretch = Math.max(1, screenWidth / Math.max(measuredTotal, 1))
  const widths = measured.map((width) => width * stretch)
  const total = measuredTotal * stretch
  const starts = useMemo(() => {
    const edges = [0]
    for (const width of measured) {
      edges.push((edges.at(-1) ?? 0) + width * stretch)
    }
    return edges.slice(0, -1)
  }, [measured, stretch])

  const initial = useMemo(
    () =>
      (restoreKey ? scrollOffsets.get()[restoreKey] : null) ?? { x: 0, y: 0 },
    [restoreKey]
  )
  const scrollX = useAnimatedValue(initial.x)
  const [range, setRange] = useState(() =>
    visibleColumns(starts, initial.x, screenWidth)
  )
  const [refreshing, setRefreshing] = useState(false)
  const shown = columns
    .map((column, index) => ({ column, index }))
    .slice(range.first, range.last + 1)

  const remember = (axis: 'x' | 'y', value: number) => {
    if (restoreKey) {
      scrollOffsets.set((all) => ({
        ...all,
        [restoreKey]: { ...(all[restoreKey] ?? initial), [axis]: value },
      }))
    }
  }

  const onScrollX = Animated.event(
    [{ nativeEvent: { contentOffset: { x: scrollX } } }],
    {
      listener: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
        remember('x', nativeEvent.contentOffset.x)
        const next = visibleColumns(
          starts,
          nativeEvent.contentOffset.x,
          screenWidth
        )
        if (next.first !== range.first || next.last !== range.last) {
          setRange(next)
        }
      },
      useNativeDriver: true,
    }
  )

  const leading =
    range.first > 0 ? <View style={{ width: starts[range.first] }} /> : null

  return (
    <View style={{ flex: 1 }}>
      <Animated.ScrollView
        contentContainerStyle={{ minWidth: '100%' }}
        contentOffset={{ x: initial.x, y: 0 }}
        horizontal
        onScroll={onScrollX}
        scrollEventThrottle={16}
        showsHorizontalScrollIndicator={false}
      >
        <View style={{ width: Math.max(total, 1) }}>
          <View
            style={{
              backgroundColor: colors.background,
              borderBottomColor: colors.border,
              borderBottomWidth: StyleSheet.hairlineWidth,
              flexDirection: 'row',
            }}
          >
            {leading}
            {shown.map(({ column, index }) => (
              <HeaderCell
                align={kinds[index] === 'number' ? 'flex-end' : 'flex-start'}
                column={column}
                key={`${column}:${index}`}
                onSort={onSort}
                order={sort?.column === column ? sort.direction : undefined}
                width={widths[index] ?? MIN_COLUMN_WIDTH}
              />
            ))}
          </View>
          <FlatList
            contentContainerStyle={{
              paddingBottom: insets.bottom + bottomInset,
            }}
            data={rows}
            extraData={range}
            getItemLayout={(_, index) => ({
              index,
              length: ROW_HEIGHT,
              offset: ROW_HEIGHT * index,
            })}
            initialNumToRender={20}
            initialScrollIndex={
              rows.length > 0
                ? Math.min(Math.floor(initial.y / ROW_HEIGHT), rows.length - 1)
                : undefined
            }
            keyExtractor={(_, index) => String(index)}
            ListFooterComponent={
              footer ? (
                <Animated.View
                  style={{
                    transform: [{ translateX: scrollX }],
                    width: screenWidth,
                  }}
                >
                  {footer}
                </Animated.View>
              ) : undefined
            }
            onEndReached={onEndReached}
            onEndReachedThreshold={2}
            onScroll={({ nativeEvent }) =>
              remember('y', nativeEvent.contentOffset.y)
            }
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  onRefresh={() => {
                    setRefreshing(true)
                    void onRefresh().finally(() => setRefreshing(false))
                  }}
                  refreshing={refreshing}
                />
              ) : undefined
            }
            renderItem={({ item: row }) => (
              <View
                style={{
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  flexDirection: 'row',
                  height: ROW_HEIGHT,
                }}
              >
                {leading}
                {shown.map(({ column, index }) => {
                  const cell = cellAt(row, index)
                  return (
                    <Pressable
                      accessibilityLabel={`${column}, ${getPreview(cell)}`}
                      accessibilityRole="button"
                      key={index}
                      onPress={() => {
                        openCell({ cell, column })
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
                        raw={row[index]}
                      />
                    </Pressable>
                  )
                })}
              </View>
            )}
            scrollEventThrottle={64}
            style={dimmed ? { opacity: 0.5 } : null}
            windowSize={9}
          />
        </View>
      </Animated.ScrollView>
    </View>
  )
}
