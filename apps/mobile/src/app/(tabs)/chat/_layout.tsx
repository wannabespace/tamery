import { Stack } from 'expo-router'

import { TabStack } from '~/ui/tab-stack'
import { useTheme } from '~/ui/theme'

const SHEET = {
  headerLargeTitleEnabled: false,
  headerTransparent: false,
  presentation: 'formSheet' as const,
  sheetAllowedDetents: [0.75, 1],
  sheetGrabberVisible: true,
}

export default function ChatLayout() {
  const { colors } = useTheme()
  const sheet = { ...SHEET, headerStyle: { backgroundColor: colors.body } }

  return (
    <TabStack title="Chat">
      <Stack.Screen
        name="[id]"
        options={{ headerLargeTitleEnabled: false, title: 'Chat' }}
      />
      <Stack.Screen name="model" options={{ ...sheet, title: 'Model' }} />
      <Stack.Screen name="target" options={{ ...sheet, title: 'Ask in' }} />
      <Stack.Screen name="usage" options={{ ...sheet, title: 'Usage' }} />
    </TabStack>
  )
}
