import { View } from 'react-native'

import type { Relation } from '~/core/browse/relations'
import { Icon } from '~/ui/icon'
import { useTheme } from '~/ui/theme'

export const RelationIcon = ({ kind }: { kind: Relation['kind'] }) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: `${colors.primary}1f`,
        borderRadius: 13,
        height: 44,
        justifyContent: 'center',
        width: 44,
      }}
    >
      <Icon
        name={kind === 'table' ? 'tablecells' : 'eye'}
        size={20}
        tone="primary"
      />
    </View>
  )
}
