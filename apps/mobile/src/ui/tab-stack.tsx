import { router, Stack } from 'expo-router'
import type { ReactNode } from 'react'

import { fonts, useTheme } from './theme'

const accountItems = () => [
  {
    accessibilityLabel: 'Settings',
    icon: { name: 'person.crop.circle', type: 'sfSymbol' } as const,
    label: 'Settings',
    onPress: () => router.push('/settings'),
    type: 'button' as const,
  },
]

export const TabStack = ({
  children,
  title,
}: {
  children?: ReactNode
  title: string
}) => {
  const { colors } = useTheme()

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.body },
        headerLargeTitleEnabled: true,
        headerLargeTitleShadowVisible: false,
        headerLargeTitleStyle: {
          color: colors.foreground,
          fontFamily: fonts.semibold,
        },
        headerShadowVisible: false,
        headerTitleStyle: {
          color: colors.foreground,
          fontFamily: fonts.semibold,
        },
        headerTransparent: true,
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title, unstable_headerRightItems: accountItems }}
      />
      {children}
    </Stack>
  )
}
