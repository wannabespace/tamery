import type { ReactNode } from 'react'
import { View } from 'react-native'

import { Icon } from './icon'
import { Press } from './press'
import { Text } from './text'
import { space } from './theme'

interface PickerChipProps {
  accessibilityLabel: string
  label: string
  leading: ReactNode
  onPress: () => void
}

export const PickerChip = ({
  accessibilityLabel,
  label,
  leading,
  onPress,
}: PickerChipProps) => (
  <Press
    accessibilityLabel={accessibilityLabel}
    accessibilityRole="button"
    hitSlop={space(2)}
    onPress={onPress}
    style={{ alignSelf: 'flex-start' }}
  >
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: space(2),
        maxWidth: '100%',
      }}
    >
      {leading}
      <Text
        numberOfLines={1}
        size="sm"
        style={{ flexShrink: 1 }}
        weight="medium"
      >
        {label}
      </Text>
      <Icon name="chevron.up.chevron.down" size={11} tone="mutedForeground" />
    </View>
  </Press>
)
