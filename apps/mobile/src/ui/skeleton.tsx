import { View } from 'react-native'

import { radius, space, useTheme } from './theme'

export const Skeleton = ({ rows }: { rows: number }) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        backgroundColor: colors.background,
        borderRadius: radius['2xl'],
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: rows }, (_, index) => (
        <View
          key={index}
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: space(3),
            minHeight: 60,
            padding: space(3),
          }}
        >
          <View
            style={{
              backgroundColor: colors.accent,
              borderRadius: radius.xl,
              height: 40,
              width: 40,
            }}
          />
          <View style={{ flex: 1, gap: space(2) }}>
            <View
              style={{
                backgroundColor: colors.accent,
                borderRadius: radius.sm,
                height: 14,
                width: '55%',
              }}
            />
            <View
              style={{
                backgroundColor: colors.accent,
                borderRadius: radius.sm,
                height: 10,
                width: '35%',
              }}
            />
          </View>
        </View>
      ))}
    </View>
  )
}
