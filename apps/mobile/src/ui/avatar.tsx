import { View } from 'react-native'

import { Text } from './text'
import { useTheme } from './theme'

interface AvatarProps {
  name: string
  size?: number
}

export const Avatar = ({ name, size = 28 }: AvatarProps) => {
  const { colors } = useTheme()

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: `${colors.primary}1f`,
        borderRadius: size * 0.3,
        height: size,
        justifyContent: 'center',
        width: size,
      }}
    >
      <Text
        style={{
          fontSize: size * 0.46,
          letterSpacing: 0,
          lineHeight: size * 0.6,
        }}
        tone="primary"
        weight="semibold"
      >
        {(/[\p{L}\p{N}]/u.exec(name)?.[0] ?? '?').toUpperCase()}
      </Text>
    </View>
  )
}
