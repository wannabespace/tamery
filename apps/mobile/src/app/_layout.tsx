import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar } from 'expo-status-bar'

import { useTheme } from '~/ui/theme'

export default function RootLayout() {
  const { colors, scheme } = useTheme()
  const navigationTheme = scheme === 'dark' ? DarkTheme : DefaultTheme

  return (
    <ThemeProvider
      value={{
        ...navigationTheme,
        colors: {
          ...navigationTheme.colors,
          background: colors.body,
          border: colors.border,
          card: colors.background,
          primary: colors.primary,
          text: colors.foreground,
        },
      }}
    >
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </ThemeProvider>
  )
}
