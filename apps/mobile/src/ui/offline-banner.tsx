import { useNetworkState } from 'expo-network'
import { View } from 'react-native'

import { Icon } from './icon'
import { Text } from './text'
import { radius, space, useTheme } from './theme'

export const OfflineBanner = () => {
  const { tint } = useTheme()
  const { isInternetReachable } = useNetworkState()

  if (isInternetReachable !== false) {
    return null
  }

  return (
    <View
      accessibilityRole="alert"
      style={{
        alignItems: 'center',
        backgroundColor: tint('warning', 0.1),
        borderColor: tint('warning', 0.25),
        borderWidth: 1,
        borderRadius: radius.xl,
        flexDirection: 'row',
        gap: space(2.5),
        padding: space(3),
      }}
    >
      <Icon name="wifi.slash" size={16} tone="warning" />
      <Text size="xs" style={{ flex: 1 }} tone="foreground">
        You&apos;re offline. Synced data stays available; opening a database
        needs the internet.
      </Text>
    </View>
  )
}
