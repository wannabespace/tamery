import type { SymbolViewProps } from 'expo-symbols'
import { Pressable } from 'react-native'

import { Glass } from './glass'
import { Icon } from './icon'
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

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Glass
        isInteractive
        style={{
          alignItems: 'center',
          height: size,
          justifyContent: 'center',
          width: size,
        }}
        tintColor={prominent ? colors.primary : undefined}
      >
        <Icon
          name={icon}
          size={size < 44 ? 16 : 22}
          tone={prominent ? 'primaryForeground' : 'foreground'}
        />
      </Glass>
    </Pressable>
  )
}
