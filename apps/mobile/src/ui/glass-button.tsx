import * as Haptics from 'expo-haptics'
import { Pressable } from 'react-native'

import { Glass } from './glass'
import { Pinwheel } from './logo'
import { Text } from './text'
import type { ColorName } from './theme'
import { space, useTheme } from './theme'

interface GlassButtonProps {
  destructive?: boolean
  disabled?: boolean
  label: string
  loading?: boolean
  onPress?: () => void
  prominent?: boolean
}

export const GlassButton = ({
  destructive,
  disabled,
  label,
  loading,
  onPress,
  prominent,
}: GlassButtonProps) => {
  const { colors } = useTheme()
  const blocked = disabled || loading
  let tone: ColorName = 'foreground'
  if (prominent) {
    tone = 'primaryForeground'
  } else if (destructive) {
    tone = 'destructive'
  }

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled: blocked }}
      disabled={blocked}
      onPress={() => {
        void Haptics.impactAsync(
          prominent
            ? Haptics.ImpactFeedbackStyle.Medium
            : Haptics.ImpactFeedbackStyle.Light
        )
        onPress?.()
      }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Glass
        isInteractive
        style={{
          alignItems: 'center',
          height: 52,
          justifyContent: 'center',
          paddingHorizontal: space(6),
        }}
        tintColor={prominent ? colors.primary : undefined}
      >
        {loading ? (
          <Pinwheel size={24} />
        ) : (
          <Text size="base" tone={tone} weight="semibold">
            {label}
          </Text>
        )}
      </Glass>
    </Pressable>
  )
}
