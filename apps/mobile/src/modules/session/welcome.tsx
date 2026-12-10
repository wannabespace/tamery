import * as Haptics from 'expo-haptics'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import {
  Animated,
  Easing,
  Pressable,
  useAnimatedValue,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  ClickHouseMark,
  MariaDBMark,
  MongoDBMark,
  MSSQLMark,
  MySQLMark,
  OracleMark,
  PostgresMark,
  SQLiteMark,
} from '~/ui/engine-marks'
import { FadeUp } from '~/ui/fade-up'
import { Glass } from '~/ui/glass'
import { Logo, Pinwheel } from '~/ui/logo'
import { Text } from '~/ui/text'
import { brand, space, useTheme } from '~/ui/theme'

interface WelcomeProps {
  isPending: boolean
  message: string | null
  onContinue: () => void
}

const HEADLINE = 'Ask your database anything.'
const COPY =
  'The AI agent reads your schema and runs read-only queries on its own. Anything that changes your data waits for you.'

const ENGINES = [
  { Mark: PostgresMark },
  { Mark: MySQLMark },
  { color: '#e8a800', Mark: ClickHouseMark },
  { Mark: SQLiteMark },
  { Mark: MongoDBMark },
  { Mark: MSSQLMark },
  { Mark: OracleMark },
  { color: '#c0765a', Mark: MariaDBMark },
]

const ORBIT = 124
const CHIP = 52
const ORBIT_PERIOD = 80_000
const ON_BRAND = '#ffffff'

const useTurn = () => {
  const turn = useAnimatedValue(0)

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(turn, {
        duration: ORBIT_PERIOD,
        easing: Easing.linear,
        toValue: 1,
        useNativeDriver: true,
      })
    )
    loop.start()
    return () => loop.stop()
  }, [turn])

  return {
    counter: turn.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '-360deg'],
    }),
    rotate: turn.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '360deg'],
    }),
  }
}

const Orbit = ({ isDark }: { isDark: boolean }) => {
  const { counter, rotate } = useTurn()
  const ring = {
    alignSelf: 'center',
    borderColor: '#ffffff1f',
    borderRadius: 999,
    borderWidth: 1,
    position: 'absolute',
  } as const

  return (
    <View style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}>
      <View style={{ ...ring, height: ORBIT * 2, width: ORBIT * 2 }} />
      <View
        style={{
          ...ring,
          height: ORBIT * 3.1,
          width: ORBIT * 3.1,
          opacity: 0.6,
        }}
      />
      <Logo animate size={136} variant={isDark ? 'brand' : 'glass'} />
      <Animated.View
        pointerEvents="none"
        style={{
          height: ORBIT * 2,
          position: 'absolute',
          transform: [{ rotate }],
          width: ORBIT * 2,
        }}
      >
        {ENGINES.map(({ color, Mark }, index) => {
          const angle = (index / ENGINES.length) * Math.PI * 2
          return (
            <Animated.View
              key={index}
              style={{
                left: ORBIT + Math.cos(angle) * ORBIT - CHIP / 2,
                position: 'absolute',
                top: ORBIT + Math.sin(angle) * ORBIT - CHIP / 2,
                transform: [{ rotate: counter }],
              }}
            >
              <Glass
                radius="xl"
                style={{
                  alignItems: 'center',
                  height: CHIP,
                  justifyContent: 'center',
                  width: CHIP,
                }}
                tintColor="#ffffffd9"
              >
                <Mark color={color} height={28} width={28} />
              </Glass>
            </Animated.View>
          )
        })}
      </Animated.View>
    </View>
  )
}

export const Welcome = ({ isPending, message, onContinue }: WelcomeProps) => {
  const { scheme } = useTheme()
  const insets = useSafeAreaInsets()
  const isDark = scheme === 'dark'

  return (
    <View
      style={{
        backgroundImage: isDark
          ? `radial-gradient(110% 55% at 50% 30%, ${brand.gradient[2]}66, transparent), linear-gradient(180deg, ${brand.night[0]}, ${brand.night[1]})`
          : `linear-gradient(170deg, ${brand.gradient[0]} 0%, ${brand.gradient[1]} 34%, ${brand.gradient[2]} 72%, #072f95 100%)`,
        flex: 1,
        overflow: 'hidden',
        paddingBottom: Math.max(insets.bottom, space(5)),
        paddingHorizontal: space(6),
        paddingTop: insets.top + space(4),
      }}
    >
      <StatusBar style="light" />
      <View
        style={{ alignItems: 'center', flexDirection: 'row', gap: space(2.5) }}
      >
        <Logo size={34} variant="glass" />
        <Text size="xl" style={{ color: ON_BRAND }} weight="bold">
          Tamery
        </Text>
      </View>
      <Orbit isDark={isDark} />
      <FadeUp style={{ gap: space(3), paddingBottom: space(6) }}>
        <Text size="3xl" style={{ color: ON_BRAND }} weight="bold">
          {HEADLINE}
        </Text>
        <Text size="base" style={{ color: '#ffffffcc' }}>
          {COPY}
        </Text>
      </FadeUp>
      <View style={{ gap: space(3) }}>
        <Pressable
          accessibilityLabel="Continue"
          accessibilityRole="button"
          accessibilityState={{ busy: isPending, disabled: isPending }}
          disabled={isPending}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
            onContinue()
          }}
        >
          <Glass
            isInteractive
            style={{
              alignItems: 'center',
              height: 58,
              justifyContent: 'center',
            }}
            tintColor={ON_BRAND}
          >
            {isPending ? (
              <Pinwheel size={26} />
            ) : (
              <Text size="base" style={{ color: '#0a2a78' }} weight="semibold">
                Continue
              </Text>
            )}
          </Glass>
        </Pressable>
        <Text
          size="xs"
          style={{
            color: message ? '#ffd6d6' : '#ffffffb3',
            textAlign: 'center',
          }}
        >
          {message ?? 'You sign in on tamery.app, then come straight back.'}
        </Text>
      </View>
    </View>
  )
}
