import { useEffect } from 'react'
import { Animated, StyleSheet, useAnimatedValue, View } from 'react-native'

import { radius, space, useTheme } from './theme'
import { useReducedMotion } from './use-reduced-motion'

export const Skeleton = ({ rows }: { rows: number }) => {
  const { colors } = useTheme()
  const pulse = useAnimatedValue(1)
  const reduced = useReducedMotion()

  useEffect(() => {
    if (reduced !== false) {
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          duration: 900,
          toValue: 0.45,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          duration: 900,
          toValue: 1,
          useNativeDriver: true,
        }),
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [pulse, reduced])

  return (
    <Animated.View
      style={{
        backgroundColor: colors.background,
        borderColor: colors.border,
        borderRadius: radius['2xl'],
        borderWidth: StyleSheet.hairlineWidth,
        opacity: pulse,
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
            minHeight: 64,
            paddingHorizontal: space(4),
            paddingVertical: space(3),
          }}
        >
          <View
            style={{
              backgroundColor: colors.accent,
              borderRadius: 10,
              height: 36,
              width: 36,
            }}
          />
          <View style={{ flex: 1, gap: space(2) }}>
            <View
              style={{
                backgroundColor: colors.accent,
                borderRadius: radius.sm,
                height: 14,
                width: index % 2 === 0 ? '52%' : '38%',
              }}
            />
            <View
              style={{
                backgroundColor: colors.accent,
                borderRadius: radius.sm,
                height: 10,
                width: '68%',
              }}
            />
          </View>
        </View>
      ))}
    </Animated.View>
  )
}
