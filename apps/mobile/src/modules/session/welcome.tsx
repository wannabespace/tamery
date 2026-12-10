import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  useAnimatedValue,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { FadeUp } from '~/ui/fade-up'
import { GlassButton } from '~/ui/glass-button'
import { Logo } from '~/ui/logo'
import { Text } from '~/ui/text'
import { brand, space, useTheme } from '~/ui/theme'
import { useReducedMotion } from '~/ui/use-reduced-motion'

interface WelcomeProps {
  isPending: boolean
  message: string | null
  onContinue: () => void
}

const LOGO = 128
const RINGS = [104, 164]

interface SatelliteProps {
  period: number
  phase: number
  radius: number
  size: number
  sky?: boolean
}

const SATELLITES: SatelliteProps[] = [
  { period: 48_000, phase: 0.08, radius: 104, size: 7 },
  { period: 84_000, phase: 0.55, radius: 164, size: 5 },
  { period: 84_000, phase: 0.9, radius: 164, size: 9, sky: true },
]

const Satellite = ({ period, phase, radius, size, sky }: SatelliteProps) => {
  const { colors } = useTheme()
  const turn = useAnimatedValue(phase)
  const reduced = useReducedMotion()

  useEffect(() => {
    if (reduced !== false) {
      return
    }
    const loop = Animated.loop(
      Animated.timing(turn, {
        duration: period,
        easing: Easing.linear,
        toValue: phase + 1,
        useNativeDriver: true,
      })
    )
    loop.start()
    return () => loop.stop()
  }, [period, phase, reduced, turn])

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        alignItems: 'center',
        height: radius * 2,
        position: 'absolute',
        transform: [
          {
            rotate: turn.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '360deg'],
            }),
          },
        ],
        width: radius * 2,
      }}
    >
      <View
        style={{
          backgroundColor: sky ? brand.sky : colors.primary,
          borderRadius: size,
          height: size,
          marginTop: -size / 2,
          width: size,
        }}
      />
    </Animated.View>
  )
}

const Orbit = () => {
  const { colors } = useTheme()
  return (
    <View
      accessibilityElementsHidden
      style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}
    >
      {RINGS.map((radius) => (
        <View
          key={radius}
          style={{
            borderColor: `${colors.foreground}14`,
            borderRadius: radius,
            borderWidth: 1,
            height: radius * 2,
            position: 'absolute',
            width: radius * 2,
          }}
        />
      ))}
      {SATELLITES.map((satellite) => (
        <Satellite key={satellite.phase} {...satellite} />
      ))}
      <Logo animate size={LOGO} />
    </View>
  )
}

export const Welcome = ({ isPending, message, onContinue }: WelcomeProps) => {
  const insets = useSafeAreaInsets()

  useEffect(() => {
    if (message) {
      AccessibilityInfo.announceForAccessibility(message)
    }
  }, [message])

  return (
    <View
      style={{
        flex: 1,
        paddingBottom: Math.max(insets.bottom, space(5)),
        paddingHorizontal: space(6),
        paddingTop: insets.top,
      }}
    >
      <StatusBar style="auto" />
      <Orbit />
      <FadeUp style={{ gap: space(3), paddingBottom: space(8) }}>
        <Text accessibilityRole="header" size="3xl" weight="semibold">
          Ask your database anything.
        </Text>
        <Text size="base" tone="mutedForeground">
          The agent reads your schema and runs read‑only queries. Anything that
          changes your data waits for you.
        </Text>
      </FadeUp>
      <GlassButton
        label="Continue"
        loading={isPending}
        onPress={onContinue}
        prominent
      />
      <Text
        size="xs"
        style={{ paddingTop: space(3), textAlign: 'center' }}
        tone={message ? 'destructive' : 'mutedForeground'}
      >
        {message ?? 'You sign in on tamery.app, then come straight back.'}
      </Text>
    </View>
  )
}
