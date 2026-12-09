import { Stack } from 'expo-router'

import { AccountButton } from './account-button'
import { fonts, useTheme } from './theme'

const renderAccountButton = () => <AccountButton />

export const TabStack = ({ title }: { title: string }) => {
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
    </Stack>
  )
}
