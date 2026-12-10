import * as Haptics from 'expo-haptics'
import { Pressable } from 'react-native'

import { Glass } from './glass'
import { Pinwheel } from './logo'
import { Text } from './text'
import type { ColorName } from './theme'
import { space, useTheme } from './theme'

interface GlassButtonProps {
  compact?: boolean
  destructive?: boolean
  disabled?: boolean
  label: string
  loading?: boolean
  onPress?: () => void
  prominent?: boolean
}

export const GlassButton = ({
  compact,
  destructive,
  disabled,
  label,
  loading,
  onPress,
  prominent,
}: GlassButtonProps) => {
  const { colors } = useTheme()
  const blocked = disabled || loading
  const tinted = prominent && !disabled
  let tone: ColorName = 'foreground'
  if (disabled) {
    tone = 'mutedForeground'
  } else if (prominent) {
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
        if (prominent) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        }
        onPress?.()
      }}
    >
      <Glass
        isInteractive
        style={{
          alignItems: 'center',
          height: compact ? 44 : 52,
          justifyContent: 'center',
          paddingHorizontal: space(compact ? 6 : 5),
        }}
        tintColor={tinted ? colors.primary : undefined}
      >
        {loading ? (
          <Pinwheel
            size={compact ? 20 : 24}
            variant={tinted ? 'glass' : 'brand'}
          />
        ) : (
          <Text
            numberOfLines={1}
            size="base"
            tone={tone}
            weight={tinted ? 'semibold' : 'medium'}
          >
            {label}
          </Text>
        )}
      </Glass>
    </Pressable>
  )
}
