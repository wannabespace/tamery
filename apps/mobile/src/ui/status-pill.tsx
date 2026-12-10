import { View } from 'react-native'

import { Text } from './text'
import type { ColorName } from './theme'
import { space, useTheme } from './theme'

interface StatusPillProps {
  label: string
  tone: Extract<
    ColorName,
    'mutedForeground' | 'primary' | 'success' | 'warning'
  >
}

export const StatusPill = ({ label, tone }: StatusPillProps) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        flexShrink: 0,
        gap: space(1.5),
      }}
    >
      <View
        style={{
          backgroundColor: colors[tone],
          borderRadius: 3,
          height: 6,
          width: 6,
        }}
      />
      <Text size="xs" tone={tone === 'mutedForeground' ? tone : 'foreground'}>
        {label}
      </Text>
    </View>
  )
}
