import { router } from 'expo-router'
import { useState } from 'react'
import { AccessibilityInfo, FlatList, ScrollView, View } from 'react-native'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import type { ConditionOperator } from '~/core/browse/conditions'
import {
  checkCondition,
  conditionValues,
  getValueKind,
  OPERATOR_LABELS,
  operatorsFor,
  valueCount,
} from '~/core/browse/conditions'
import type { TableColumn } from '~/core/browse/rows'
import { GlassButton } from '~/ui/glass-button'
import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'
import { Press } from '~/ui/press'
import { Text } from '~/ui/text'
import { TextField } from '~/ui/text-field'
import { radius, space, useTheme } from '~/ui/theme'

import { filterTarget, updateTableView } from './table-view'

const SEARCHABLE_COLUMNS = 8

const Chip = ({
  label,
  onPress,
  selected,
}: {
  label: string
  onPress: () => void
  selected: boolean
}) => {
  const { colors } = useTheme()

  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={space(1)}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: selected ? `${colors.primary}1f` : colors.accent,
        borderRadius: radius.full,
        justifyContent: 'center',
        minHeight: 36,
        paddingHorizontal: space(3.5),
      }}
    >
      <Text
        size="sm"
        tone={selected ? 'primary' : 'foreground'}
        weight="medium"
      >
        {label}
      </Text>
    </Press>
  )
}

const ColumnStep = ({
  columns,
  onPick,
}: {
  columns: TableColumn[]
  onPick: (column: TableColumn) => void
}) => {
  const { colors } = useTheme()
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const shown = term
    ? columns.filter(({ name }) => name.toLowerCase().includes(term))
    : columns

  return (
    <View style={{ flex: 1, gap: space(3) }}>
      <Text
        accessibilityRole="header"
        size="lg"
        style={{ paddingHorizontal: space(5) }}
        weight="semibold"
      >
        Filter by
      </Text>
      {columns.length > SEARCHABLE_COLUMNS ? (
        <View style={{ paddingHorizontal: space(4) }}>
          <TextField
            accessibilityLabel="Search columns"
            clearButtonMode="while-editing"
            onChangeText={setSearch}
            placeholder={`Search ${columns.length.toLocaleString('en-US')} columns`}
            returnKeyType="search"
            style={{ backgroundColor: colors.accent }}
            value={search}
          />
        </View>
      ) : null}
      <FlatList
        data={shown}
        initialNumToRender={16}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={({ name }) => name}
        ListEmptyComponent={
          <Text
            size="sm"
            style={{ padding: space(5), textAlign: 'center' }}
            tone="mutedForeground"
          >
            No column matches “{search.trim()}”.
          </Text>
        }
        renderItem={({ item }) => (
          <ListRow
            chevron
            monoSubtitle
            onPress={() => onPick(item)}
            subtitle={item.type || undefined}
            title={item.name}
          />
        )}
      />
    </View>
  )
}

const ConditionStep = ({
  column,
  onBack,
  onAdd,
}: {
  column: TableColumn
  onAdd: (operator: ConditionOperator, values: string[]) => void
  onBack: () => void
}) => {
  const { colors } = useTheme()
  const operators = operatorsFor(column.type)
  const kind = getValueKind(column.type)
  const [operator, setOperator] = useState(operators[0] ?? 'isNull')
  const [inputs, setInputs] = useState(['', ''])
  const [error, setError] = useState<string | null>(null)
  const count = valueCount(operator)
  const numeric = kind === 'number'

  const setInput = (index: number, value: string) => {
    setError(null)
    setInputs((current) =>
      current.map((item, at) => (at === index ? value : item))
    )
  }

  const add = () => {
    const values = conditionValues(operator, inputs)
    const problem = checkCondition(column.type, { operator, values })
    if (problem) {
      setError(problem)
      AccessibilityInfo.announceForAccessibility(problem)
      return
    }
    onAdd(operator, values)
  }

  const field = (index: number, placeholder: string) => (
    <TextField
      accessibilityLabel={placeholder}
      keyboardType={numeric ? 'numbers-and-punctuation' : 'default'}
      onChangeText={(value) => setInput(index, value)}
      onSubmitEditing={add}
      placeholder={placeholder}
      returnKeyType="done"
      style={{ backgroundColor: colors.accent, flex: 1 }}
      value={inputs[index]}
    />
  )

  let values = null
  if (count > 0 && kind === 'boolean') {
    values = (
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        {['true', 'false'].map((value) => (
          <Chip
            key={value}
            label={value === 'true' ? 'True' : 'False'}
            onPress={() => setInput(0, value)}
            selected={inputs[0] === value}
          />
        ))}
      </View>
    )
  } else if (count === 2) {
    values = (
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        {field(0, 'From')}
        {field(1, 'To')}
      </View>
    )
  } else if (count === 1) {
    values = field(
      0,
      operator === 'in' ? 'Values, separated by commas' : 'Value'
    )
  }

  return (
    <ScrollView
      contentContainerStyle={{
        gap: space(5),
        paddingBottom: space(8),
        paddingHorizontal: space(5),
      }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ gap: space(1) }}>
        <View style={{ alignItems: 'flex-start' }}>
          <Press
            accessibilityLabel="Back to columns"
            accessibilityRole="button"
            hitSlop={space(2)}
            onPress={onBack}
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: space(1),
            }}
          >
            <Icon name="chevron.backward" size={13} tone="primary" />
            <Text size="sm" tone="primary">
              Columns
            </Text>
          </Press>
        </View>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          size="lg"
          weight="semibold"
        >
          {column.name}
        </Text>
        {column.type ? (
          <Text mono numberOfLines={1} size="xs" tone="mutedForeground">
            {column.type}
          </Text>
        ) : null}
      </View>
      <View
        accessibilityLabel="Condition"
        accessibilityRole="radiogroup"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}
      >
        {operators.map((option) => (
          <Chip
            key={option}
            label={OPERATOR_LABELS[option]}
            onPress={() => {
              setOperator(option)
              setError(null)
            }}
            selected={option === operator}
          />
        ))}
      </View>
      {values ? (
        <View style={{ gap: space(2) }}>
          {values}
          {error ? (
            <Text accessibilityRole="alert" size="xs" tone="destructive">
              {error}
            </Text>
          ) : null}
        </View>
      ) : null}
      <GlassButton label="Add filter" onPress={add} prominent />
    </ScrollView>
  )
}

export const FilterSheet = () => {
  const target = useSubscription(filterTarget)
  const [column, setColumn] = useState<TableColumn | null>(null)
  if (!target) {
    return null
  }

  return (
    <View collapsable={false} style={{ flex: 1, paddingTop: space(9) }}>
      {column ? (
        <ConditionStep
          column={column}
          onAdd={(operator, values) => {
            void posthog.capture('table_filter_added', {
              kind: getValueKind(column.type),
              operator,
            })
            updateTableView(target.viewKey, (view) => ({
              ...view,
              conditions: [
                ...view.conditions,
                { column: column.name, operator, values },
              ],
            }))
            router.back()
          }}
          onBack={() => setColumn(null)}
        />
      ) : (
        <ColumnStep columns={target.columns} onPick={setColumn} />
      )}
    </View>
  )
}
