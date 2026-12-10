import { Stack } from 'expo-router'
import type { ReactNode } from 'react'

import { AccountButton } from './account-button'
import { fonts, useTheme } from './theme'

const renderAccountButton = () => <AccountButton />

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
        options={{ headerRight: renderAccountButton, title }}
      />
      {children}
    </Stack>
  )
}
