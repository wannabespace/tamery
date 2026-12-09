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
}

export const GlassIconButton = ({
  disabled,
  icon,
  label,
  onPress,
  prominent,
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
          height: 44,
          justifyContent: 'center',
          width: 44,
        }}
        tintColor={prominent ? colors.primary : undefined}
      >
        <Icon
          name={icon}
          tone={prominent ? 'primaryForeground' : 'foreground'}
        />
      </Glass>
    </Pressable>
  )
}
