import { View } from 'react-native'

import { Text } from './text'
import { brand } from './theme'

interface AvatarProps {
  name: string
  size?: number
}

export const Avatar = ({ name, size = 28 }: AvatarProps) => (
  <View
    style={{
      alignItems: 'center',
      backgroundImage: `linear-gradient(150deg, ${brand.gradient[0]}, ${brand.gradient[2]})`,
      borderRadius: size * 0.3,
      height: size,
      justifyContent: 'center',
      width: size,
    }}
  >
    <Text
      style={{
        color: '#ffffff',
        fontSize: size * 0.46,
        letterSpacing: 0,
        lineHeight: size * 0.6,
      }}
      weight="bold"
    >
      {name.trim().charAt(0).toUpperCase()}
    </Text>
  </View>
)
