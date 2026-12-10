import { TextInput } from 'react-native'
import type { TextInputProps } from 'react-native'

import {
  fonts,
  maxFontScale,
  radius,
  space,
  textSizes,
  useTheme,
} from './theme'

export const TextField = ({ style, ...props }: TextInputProps) => {
  const { colors } = useTheme()

  return (
    <TextInput
      maxFontSizeMultiplier={maxFontScale.body}
      autoCapitalize="none"
      autoCorrect={false}
      placeholderTextColor={colors.mutedForeground}
      style={[
        textSizes.base,
        {
          backgroundColor: colors.input,
          borderRadius: radius.xl,
          color: colors.foreground,
          fontFamily: fonts.regular,
          minHeight: 52,
          paddingHorizontal: space(4),
          paddingVertical: space(3),
        },
        style,
      ]}
      {...props}
    />
  )
}
