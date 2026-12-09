import { useState } from 'react'
import { TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Glass } from '~/ui/glass'
import { GlassIconButton } from '~/ui/glass-icon-button'
import { fonts, space, textSizes, useTheme } from '~/ui/theme'
import { useKeyboardHeight } from '~/ui/use-keyboard-height'

export const Composer = () => {
  const { colors } = useTheme()
  const [value, setValue] = useState('')
  const insets = useSafeAreaInsets()
  const keyboardHeight = useKeyboardHeight()

  return (
    <View
      pointerEvents="box-none"
      style={{
        bottom: keyboardHeight || insets.bottom,
        left: 0,
        padding: space(3),
        position: 'absolute',
        right: 0,
      }}
    >
      <Glass
        radius="4xl"
        style={{
          alignItems: 'flex-end',
          flexDirection: 'row',
          gap: space(2),
          padding: space(1.5),
          paddingLeft: space(4),
        }}
      >
        <TextInput
          multiline
          onChangeText={setValue}
          placeholder="Ask Tamery"
          placeholderTextColor={colors.mutedForeground}
          style={{
            ...textSizes.base,
            color: colors.foreground,
            flex: 1,
            fontFamily: fonts.regular,
            maxHeight: 120,
            paddingVertical: space(2.5),
          }}
          value={value}
        />
        <GlassIconButton
          disabled={value.trim() === ''}
          icon="arrow.up"
          label="Send"
          prominent
        />
      </Glass>
    </View>
  )
}
