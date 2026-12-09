import { useState } from 'react'
import { Pressable, View } from 'react-native'
import type { TextInputProps } from 'react-native'

import { Icon } from './icon'
import { TextField } from './text-field'
import { space } from './theme'

export const SecretField = (props: TextInputProps) => {
  const [revealed, setRevealed] = useState(false)

  return (
    <View style={{ justifyContent: 'center' }}>
      <TextField
        secureTextEntry={!revealed}
        style={{ paddingRight: space(12) }}
        textContentType="none"
        {...props}
      />
      <Pressable
        accessibilityLabel={revealed ? 'Hide' : 'Show'}
        accessibilityRole="button"
        hitSlop={space(2)}
        onPress={() => setRevealed((value) => !value)}
        style={{ position: 'absolute', right: space(4) }}
      >
        <Icon
          name={revealed ? 'eye.slash' : 'eye'}
          size={20}
          tone="mutedForeground"
        />
      </Pressable>
    </View>
  )
}
