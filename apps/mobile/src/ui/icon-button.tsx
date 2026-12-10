import type { SymbolViewProps } from 'expo-symbols'

import { Icon } from './icon'
import { Press } from './press'
import { useTheme } from './theme'

const SIZE = 36
const MIN_TARGET = 44

interface IconButtonProps {
  disabled?: boolean
  icon: SymbolViewProps['name']
  label: string
  onPress?: () => void
}

export const IconButton = ({
  disabled,
  icon,
  label,
  onPress,
}: IconButtonProps) => {
  const { colors } = useTheme()

  return (
    <Press
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={(MIN_TARGET - SIZE) / 2}
      onPress={onPress}
      style={{
        alignItems: 'center',
        backgroundColor: disabled ? colors.accent : colors.primary,
        borderRadius: SIZE / 2,
        height: SIZE,
        justifyContent: 'center',
        width: SIZE,
      }}
    >
      <Icon
        name={icon}
        size={16}
        tone={disabled ? 'mutedForeground' : 'primaryForeground'}
      />
    </Press>
  )
}
