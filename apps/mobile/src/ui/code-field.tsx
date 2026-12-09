import { TextInput } from 'react-native'
import type { TextInputProps } from 'react-native'

import { fonts, radius, space, textSizes, useTheme } from './theme'

export const CodeField = ({ style, ...props }: TextInputProps) => {
  const { colors } = useTheme()

  return (
    <TextInput
      autoCapitalize="none"
      autoCorrect={false}
      multiline
      placeholderTextColor={colors.mutedForeground}
      spellCheck={false}
      style={[
        textSizes.sm,
        {
          backgroundColor: colors.input,
          borderRadius: radius.xl,
          color: colors.foreground,
          fontFamily: fonts.mono,
          maxHeight: 200,
          minHeight: 112,
          padding: space(3.5),
          textAlignVertical: 'top',
        },
        style,
      ]}
      {...props}
    />
  )
}
