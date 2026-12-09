import { GlassView } from 'expo-glass-effect'
import type { GlassViewProps } from 'expo-glass-effect'

import { radius as radii } from './theme'

interface GlassProps extends GlassViewProps {
  radius?: keyof typeof radii
}

export const Glass = ({ radius = 'full', style, ...props }: GlassProps) => (
  <GlassView style={[{ borderRadius: radii[radius] }, style]} {...props} />
)
