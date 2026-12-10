import { View } from 'react-native'

import { Text } from './text'
import { radius, space, useTheme } from './theme'

const HEX = /^#[\da-f]{6}$/iu

interface ChipProps {
  color?: string | null
  label: string
}

export const Chip = ({ color, label }: ChipProps) => {
  const { colors } = useTheme()
  const tint = color && HEX.test(color) ? color : colors.mutedForeground

  return (
    <View
      style={{
        backgroundColor: `${tint}24`,
        borderRadius: radius.sm,
        paddingHorizontal: space(2),
        paddingVertical: 3,
      }}
    >
      <Text size="2xs" style={{ color: tint }} weight="semibold">
        {label}
      </Text>
    </View>
  )
}
