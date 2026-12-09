import { Pressable } from 'react-native'

import { Glass } from './glass'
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
      onPress={onPress}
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
        <Text size="base" tone={tone} weight="semibold">
          {loading ? 'Please wait…' : label}
        </Text>
      </Glass>
    </Pressable>
  )
}
