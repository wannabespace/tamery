import type { SymbolViewProps } from 'expo-symbols'
import { Pressable } from 'react-native'

import { Glass } from './glass'
import { Icon } from './icon'
import type { ColorName } from './theme'
import { useTheme } from './theme'

interface GlassIconButtonProps {
  disabled?: boolean
  icon: SymbolViewProps['name']
  label: string
  onPress?: () => void
  prominent?: boolean
  size?: number
}

export const GlassIconButton = ({
  disabled,
  icon,
  label,
  onPress,
  prominent,
  size = 44,
}: GlassIconButtonProps) => {
  const { colors } = useTheme()
  const tinted = prominent && !disabled
  let tone: ColorName = 'foreground'
  if (disabled) {
    tone = 'mutedForeground'
  } else if (prominent) {
    tone = 'primaryForeground'
  }

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      <Glass
        isInteractive
        style={{
          alignItems: 'center',
          height: size,
          justifyContent: 'center',
          width: size,
        }}
        tintColor={tinted ? colors.primary : undefined}
      >
        <Icon name={icon} size={size < 44 ? 16 : 22} tone={tone} />
      </Glass>
    </Pressable>
  )
}
