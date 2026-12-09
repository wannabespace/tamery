import { View } from 'react-native'

import { Text } from './text'
import type { ColorName } from './theme'
import { radius, space, useTheme } from './theme'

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
        backgroundColor: `${colors[tone]}22`,
        borderRadius: radius.full,
        flexDirection: 'row',
        gap: space(1.5),
        paddingHorizontal: space(2.5),
        paddingVertical: space(1),
      }}
    >
      <View
        style={{
          backgroundColor: colors[tone],
          borderRadius: radius.full,
          height: 6,
          width: 6,
        }}
      />
      <Text size="2xs" tone={tone} weight="semibold">
        {label}
      </Text>
    </View>
  )
}
