import { Pressable } from 'react-native'

import { Glass } from '~/ui/glass'
import { Icon } from '~/ui/icon'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

interface DatabaseChipProps {
  name: string
  onPress: () => void
}

export const DatabaseChip = ({ name, onPress }: DatabaseChipProps) => (
  <Pressable
    accessibilityLabel={`Database ${name}`}
    accessibilityRole="button"
    onPress={onPress}
    style={{ alignSelf: 'flex-start' }}
  >
    <Glass
      isInteractive
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: space(1.5),
        paddingHorizontal: space(3.5),
        paddingVertical: space(2),
      }}
    >
      <Icon name="cylinder" size={15} tone="primary" />
      <Text numberOfLines={1} size="sm" weight="semibold">
        {name}
      </Text>
      <Icon name="chevron.up.chevron.down" size={12} tone="mutedForeground" />
    </Glass>
  </Pressable>
)
