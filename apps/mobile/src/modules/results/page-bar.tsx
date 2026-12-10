import { Pressable, StyleSheet, View } from 'react-native'

import { Icon } from '~/ui/icon'
import { Text } from '~/ui/text'
import { space, useTheme } from '~/ui/theme'

interface PageBarProps {
  hasNext: boolean
  label: string
  onNext: () => void
  onPrevious: () => void
  page: number
}

const Step = ({
  disabled,
  icon,
  label,
  onPress,
}: {
  disabled: boolean
  icon: 'chevron.backward' | 'chevron.forward'
  label: string
  onPress: () => void
}) => (
  <Pressable
    accessibilityLabel={label}
    accessibilityRole="button"
    accessibilityState={{ disabled }}
    disabled={disabled}
    hitSlop={space(1)}
    onPress={onPress}
    style={{
      alignItems: 'center',
      height: 44,
      justifyContent: 'center',
      opacity: disabled ? 0.3 : 1,
      width: 44,
    }}
  >
    <Icon name={icon} size={16} />
  </Pressable>
)

export const PageBar = ({
  hasNext,
  label,
  onNext,
  onPrevious,
  page,
}: PageBarProps) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        alignItems: 'center',
        borderBottomColor: colors.border,
        borderBottomWidth: StyleSheet.hairlineWidth,
        flexDirection: 'row',
        paddingLeft: space(4),
        paddingRight: space(1),
      }}
    >
      <Text numeric size="xs" style={{ flex: 1 }} tone="mutedForeground">
        {label}
      </Text>
      <Step
        disabled={page === 0}
        icon="chevron.backward"
        label="Previous page"
        onPress={onPrevious}
      />
      <Step
        disabled={!hasNext}
        icon="chevron.forward"
        label="Next page"
        onPress={onNext}
      />
    </View>
  )
}
