import { useState } from 'react'
import { TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Glass } from '~/ui/glass'
import { GlassIconButton } from '~/ui/glass-icon-button'
import { fonts, maxFontScale, space, textSizes, useTheme } from '~/ui/theme'
import { useKeyboardHeight } from '~/ui/use-keyboard-height'

interface ComposerProps {
  disabled?: boolean
  isWorking?: boolean
  onSend: (text: string) => void
  onStop?: () => void
  placeholder?: string
}

export const Composer = ({
  disabled,
  isWorking,
  onSend,
  onStop,
  placeholder = 'Ask Tamery',
}: ComposerProps) => {
  const { colors } = useTheme()
  const [value, setValue] = useState('')
  const insets = useSafeAreaInsets()
  const keyboardHeight = useKeyboardHeight()
  const text = value.trim()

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
          padding: space(1),
          paddingLeft: space(4),
        }}
      >
        <TextInput
          maxFontSizeMultiplier={maxFontScale.body}
          editable={!disabled}
          multiline
          onChangeText={setValue}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedForeground}
          style={{
            ...textSizes.base,
            color: colors.foreground,
            flex: 1,
            fontFamily: fonts.regular,
            maxHeight: 120,
            paddingVertical: space(2),
          }}
          value={value}
        />
        {isWorking && !text ? (
          <GlassIconButton
            icon="stop.fill"
            label="Stop"
            onPress={onStop}
            prominent
            size={36}
          />
        ) : (
          <GlassIconButton
            disabled={disabled || text === ''}
            icon="arrow.up"
            label="Send"
            onPress={() => {
              onSend(text)
              setValue('')
            }}
            prominent
            size={36}
          />
        )}
      </Glass>
    </View>
  )
}
