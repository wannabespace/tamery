import { ScrollView, View } from 'react-native'

import type { Condition } from '~/core/browse/conditions'
import { describeCondition } from '~/core/browse/conditions'
import { Icon } from '~/ui/icon'
import { Press } from '~/ui/press'
import { Text } from '~/ui/text'
import { maxFontScale, radius, space, useTheme } from '~/ui/theme'

const Token = ({
  label,
  onRemove,
  removeLabel,
}: {
  label: string
  onRemove: () => void
  removeLabel: string
}) => {
  const { colors } = useTheme()

  return (
    <Press
      accessibilityHint="Removes it"
      accessibilityLabel={removeLabel}
      accessibilityRole="button"
      hitSlop={{ bottom: space(2), top: space(2) }}
      onPress={onRemove}
      style={{
        alignItems: 'center',
        backgroundColor: colors.accent,
        borderRadius: radius.full,
        flexDirection: 'row',
        gap: space(1.5),
        height: 30,
        maxWidth: 260,
        paddingLeft: space(3),
        paddingRight: space(2),
      }}
    >
      <Text
        maxFontSizeMultiplier={maxFontScale.data}
        numberOfLines={1}
        size="xs"
        style={{ flexShrink: 1 }}
        weight="medium"
      >
        {label}
      </Text>
      <Icon name="xmark.circle.fill" size={14} tone="mutedForeground" />
    </Press>
  )
}

export const FilterBar = ({
  conditions,
  onClear,
  onRemove,
}: {
  conditions: Condition[]
  onClear: () => void
  onRemove: (index: number) => void
}) => (
  <View>
    <ScrollView
      contentContainerStyle={{
        alignItems: 'center',
        gap: space(2),
        paddingHorizontal: space(4),
        paddingVertical: space(2),
      }}
      horizontal
      showsHorizontalScrollIndicator={false}
    >
      {conditions.map((condition, index) => {
        const label = describeCondition(condition)
        return (
          <Token
            key={`${index}:${label}`}
            label={label}
            onRemove={() => onRemove(index)}
            removeLabel={`Remove filter ${label}`}
          />
        )
      })}
      <Press
        accessibilityLabel="Clear all filters"
        accessibilityRole="button"
        hitSlop={space(2)}
        onPress={onClear}
        style={{ paddingHorizontal: space(1) }}
      >
        <Text
          maxFontSizeMultiplier={maxFontScale.data}
          size="xs"
          tone="primary"
          weight="medium"
        >
          Clear all
        </Text>
      </Press>
    </ScrollView>
  </View>
)
