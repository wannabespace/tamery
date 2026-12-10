import { Text as NativeText } from 'react-native'
import type { TextProps as NativeTextProps } from 'react-native'

import { fonts, maxFontScale, textSizes, useTheme } from './theme'
import type { ColorName } from './theme'

interface TextProps extends NativeTextProps {
  size?: keyof typeof textSizes
  mono?: boolean
  numeric?: boolean
  tone?: ColorName
  weight?: 'bold' | 'medium' | 'regular' | 'semibold'
}

const DISPLAY_SIZES = new Set(['2xl', '3xl', '4xl'])

const MONO_WEIGHTS = {
  bold: fonts.monoMedium,
  medium: fonts.monoMedium,
  regular: fonts.mono,
  semibold: fonts.monoMedium,
}

export const Text = ({
  mono,
  numeric,
  size = 'base',
  style,
  tone = 'foreground',
  weight = 'regular',
  ...props
}: TextProps) => {
  const { colors } = useTheme()

  return (
    <NativeText
      maxFontSizeMultiplier={
        DISPLAY_SIZES.has(size) ? maxFontScale.display : maxFontScale.body
      }
      style={[
        textSizes[size],
        {
          color: colors[tone],
          fontFamily: mono ? MONO_WEIGHTS[weight] : fonts[weight],
        },
        numeric ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
      {...props}
    />
  )
}
