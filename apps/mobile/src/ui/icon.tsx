import { SymbolView } from 'expo-symbols'
import type { SymbolViewProps } from 'expo-symbols'

import { useTheme } from './theme'
import type { ColorName } from './theme'

interface IconProps {
  name: SymbolViewProps['name']
  size?: number
  tone?: ColorName
}

export const Icon = ({ name, size = 22, tone = 'foreground' }: IconProps) => {
  const { colors } = useTheme()

  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={colors[tone]}
      weight="medium"
    />
  )
}
