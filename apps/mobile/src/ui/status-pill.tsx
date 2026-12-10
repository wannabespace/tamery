import { View } from 'react-native'

import { Text } from './text'
import type { ColorName } from './theme'
import { space, useTheme } from './theme'

const HEX = /^#[\da-f]{6}$/iu

interface StatusPillProps {
  color?: string | null
  label: string
  tone: Extract<
    ColorName,
    'mutedForeground' | 'primary' | 'success' | 'warning'
  >
}

export const StatusPill = ({ color, label, tone }: StatusPillProps) => {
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
          backgroundColor: color && HEX.test(color) ? color : colors[tone],
          borderRadius: 3,
          height: 6,
          width: 6,
        }}
      />
      <Text
        numberOfLines={1}
        size="xs"
        style={{ flexShrink: 1 }}
        tone={tone === 'mutedForeground' ? tone : 'foreground'}
      >
        {label}
      </Text>
    </View>
  )
}
