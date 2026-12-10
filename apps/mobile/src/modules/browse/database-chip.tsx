import { View } from 'react-native'

import { Icon } from '~/ui/icon'
import { Press } from '~/ui/press'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

interface DatabaseChipProps {
  name: string
  onPress: () => void
}

export const DatabaseChip = ({ name, onPress }: DatabaseChipProps) => (
  <Press
    accessibilityLabel={`Database ${name}`}
    accessibilityRole="button"
    hitSlop={space(2)}
    onPress={onPress}
    style={{ alignSelf: 'flex-start' }}
  >
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: space(2) }}>
      <Icon name="cylinder" size={16} tone="mutedForeground" />
      <Text
        numberOfLines={1}
        size="sm"
        style={{ flexShrink: 1 }}
        weight="medium"
      >
        {name}
      </Text>
      <Icon name="chevron.up.chevron.down" size={11} tone="mutedForeground" />
    </View>
  </Press>
)
