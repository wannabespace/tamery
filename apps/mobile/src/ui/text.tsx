import { Text as NativeText } from 'react-native'
import type { TextProps as NativeTextProps } from 'react-native'

import { fonts, textSizes, useTheme } from './theme'
import type { ColorName } from './theme'

interface TextProps extends NativeTextProps {
  size?: keyof typeof textSizes
  mono?: boolean
  tone?: ColorName
  weight?: 'bold' | 'medium' | 'regular' | 'semibold'
}

const MONO_WEIGHTS = {
  bold: fonts.monoMedium,
  medium: fonts.monoMedium,
  regular: fonts.mono,
  semibold: fonts.monoMedium,
}

export const Text = ({
  mono,
  size = 'base',
  style,
  tone = 'foreground',
  weight = 'regular',
  ...props
}: TextProps) => {
  const { colors } = useTheme()

  return (
    <NativeText
      style={[
        textSizes[size],
        {
          color: colors[tone],
          fontFamily: mono ? MONO_WEIGHTS[weight] : fonts[weight],
        },
        style,
      ]}
      {...props}
    />
  )
}
