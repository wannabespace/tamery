import { TextInput } from 'react-native'
import type { TextInputProps } from 'react-native'

import { fonts, maxFontScale, space, textSizes, useTheme } from './theme'

export const CodeField = ({ style, ...props }: TextInputProps) => {
  const { colors } = useTheme()

  return (
    <TextInput
      maxFontSizeMultiplier={maxFontScale.body}
      autoCapitalize="none"
      autoCorrect={false}
      multiline
      placeholderTextColor={colors.mutedForeground}
      spellCheck={false}
      style={[
        textSizes.sm,
        {
          color: colors.foreground,
          fontFamily: fonts.mono,
          maxHeight: 200,
          minHeight: 96,
          padding: space(4),
          paddingBottom: space(2),
          textAlignVertical: 'top',
        },
        style,
      ]}
      {...props}
    />
  )
}
