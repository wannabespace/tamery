import { Animated, Pressable, useAnimatedValue } from 'react-native'
import type { PressableProps, StyleProp, ViewStyle } from 'react-native'

import { motion } from './theme'

interface PressProps extends Omit<PressableProps, 'style'> {
  scale?: number
  style?: StyleProp<ViewStyle>
}

export const Press = ({
  children,
  scale = 0.97,
  style,
  ...props
}: PressProps) => {
  const pressed = useAnimatedValue(1)
  const to = (toValue: number, duration: number) =>
    Animated.timing(pressed, {
      duration,
      easing: motion.out,
      toValue,
      useNativeDriver: true,
    }).start()

  return (
    <Pressable
      onPressIn={() => to(scale, motion.duration.press)}
      onPressOut={() => to(1, motion.duration.fast)}
      {...props}
    >
      {(state) => (
        <Animated.View style={[style, { transform: [{ scale: pressed }] }]}>
          {typeof children === 'function' ? children(state) : children}
        </Animated.View>
      )}
    </Pressable>
  )
}
