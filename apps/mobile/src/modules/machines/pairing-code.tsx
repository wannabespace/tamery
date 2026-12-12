import { View } from 'react-native'

import { LEADING_WIDTH } from '~/ui/list-row'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

export const PairingCode = ({ code }: { code: string }) => (
  <View
    style={{
      paddingBottom: space(3),
      paddingLeft: space(4) + LEADING_WIDTH + space(3),
      paddingRight: space(4),
    }}
  >
    <Text
      accessibilityLabel={`Code ${[...code].join(' ')}`}
      mono
      numeric
      selectable
      size="lg"
      weight="medium"
    >
      {code}
    </Text>
  </View>
)
