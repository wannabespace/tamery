import { Stack } from 'expo-router'

import { TabStack } from '~/ui/tab-stack'

const SHEET = {
  headerLargeTitleEnabled: false,
  headerTransparent: false,
  presentation: 'formSheet' as const,
  sheetAllowedDetents: [0.75, 1],
  sheetGrabberVisible: true,
}

export default function ChatLayout() {
  return (
    <TabStack title="Chat">
      <Stack.Screen
        name="[id]"
        options={{ headerLargeTitleEnabled: false, title: 'Chat' }}
      />
      <Stack.Screen name="model" options={{ ...SHEET, title: 'Model' }} />
      <Stack.Screen name="target" options={{ ...SHEET, title: 'Ask in' }} />
      <Stack.Screen name="usage" options={{ ...SHEET, title: 'Usage' }} />
    </TabStack>
  )
}
