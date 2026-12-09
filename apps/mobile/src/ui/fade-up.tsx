import { useEffect } from 'react'
import { AccessibilityInfo, Animated, useAnimatedValue } from 'react-native'
import type { ViewProps } from 'react-native'

import { motion } from './theme'

export const FadeUp = ({ style, ...props }: ViewProps) => {
  const progress = useAnimatedValue(0)

  useEffect(() => {
    let animation: Animated.CompositeAnimation | undefined
    const run = async () => {
      const reduced = await AccessibilityInfo.isReduceMotionEnabled()
      animation = Animated.timing(progress, {
        duration: reduced ? 0 : motion.duration.slow,
        easing: motion.easing,
        toValue: 1,
        useNativeDriver: true,
      })
      animation.start()
    }
    run().catch(() => null)
    return () => animation?.stop()
  }, [progress])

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
