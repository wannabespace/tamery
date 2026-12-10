import { View } from 'react-native'

import { Text } from './text'
import { space, useTheme } from './theme'

const HEX = /^#[\da-f]{6}$/iu

interface ChipProps {
  color?: string | null
  label: string
}

export const Chip = ({ color, label }: ChipProps) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 1,
        gap: space(1.5),
      }}
    >
      <View
        style={{
          backgroundColor:
            color && HEX.test(color) ? color : colors.mutedForeground,
          borderRadius: 3,
          height: 6,
          width: 6,
        }}
      />
      <Text
        numberOfLines={1}
        size="xs"
        style={{ flexShrink: 1 }}
        tone="mutedForeground"
      >
        {label}
      </Text>
    </View>
  )
}
