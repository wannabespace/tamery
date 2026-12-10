import { useEffect } from 'react'
import { Animated, useAnimatedValue } from 'react-native'
import type { ViewProps } from 'react-native'

import { motion } from './theme'
import { useReducedMotion } from './use-reduced-motion'

export const FadeUp = ({ style, ...props }: ViewProps) => {
  const progress = useAnimatedValue(0)
  const reduced = useReducedMotion()

  useEffect(() => {
    if (reduced === null) {
      return
    }
    const animation = Animated.timing(progress, {
      duration: reduced ? 0 : motion.duration.slow,
      easing: motion.easing,
      toValue: 1,
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [progress, reduced])

  return (
    <Animated.View
      style={[
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [12, 0],
              }),
            },
          ],
        },
        style,
      ]}
      {...props}
    />
  )
}
