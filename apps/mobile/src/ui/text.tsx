import { Text as NativeText } from 'react-native'
import type { TextProps as NativeTextProps } from 'react-native'

import { fonts, textSizes, useTheme } from './theme'
import type { ColorName } from './theme'

interface TextProps extends NativeTextProps {
  size?: keyof typeof textSizes
  tone?: ColorName
  weight?: 'medium' | 'regular' | 'semibold'
}

export const Text = ({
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
          fontFamily: fonts[weight],
        },
        style,
      ]}
      {...props}
    />
  )
}
