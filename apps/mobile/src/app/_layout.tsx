import { QueryClientProvider } from '@tanstack/react-query'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { View } from 'react-native'
import { useSubscription } from 'seitu/react'

import { updateRequired } from '~/core/auth/update-required'
import { queryClient } from '~/core/query-client'
import { useSessionBoundary } from '~/modules/session/session-boundary'
import { SessionFailed } from '~/modules/session/session-failed'
import { fonts, useTheme } from '~/ui/theme'
import { UpdateRequired } from '~/ui/update-required'

void SplashScreen.preventAutoHideAsync()
SplashScreen.setOptions({ duration: 240, fade: true })

export default function RootLayout() {
  const { colors, scheme } = useTheme()
  const session = useSessionBoundary()
  const isUpdateRequired = useSubscription(updateRequired)
  const navigationTheme = scheme === 'dark' ? DarkTheme : DefaultTheme
  const isSignedIn = session.status === 'signedIn'

  useEffect(() => {
    if (
      isUpdateRequired ||
      (session.status !== 'loading' && session.status !== 'expired')
    ) {
      void SplashScreen.hideAsync()
    }
  }, [isUpdateRequired, session.status])

  let content = <View style={{ backgroundColor: colors.body, flex: 1 }} />
  if (isUpdateRequired) {
    content = <UpdateRequired />
  } else if (session.status === 'failed') {
    content = <SessionFailed message={session.message} />
  } else if (isSignedIn || session.status === 'signedOut') {
    content = (
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={isSignedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="cell"
            options={{
              contentStyle: { backgroundColor: 'transparent' },
              presentation: 'formSheet',
              sheetAllowedDetents: 'fitToContents',
              sheetGrabberVisible: true,
            }}
          />
          <Stack.Screen
            name="filter"
            options={{
              contentStyle: { backgroundColor: 'transparent' },
              presentation: 'formSheet',
              sheetAllowedDetents: [0.6, 1],
              sheetGrabberVisible: true,
            }}
          />
          <Stack.Screen
            name="settings"
            options={{
              headerShown: true,
              headerTitleStyle: {
                color: colors.foreground,
                fontFamily: fonts.semibold,
              },
              presentation: 'modal',
              title: 'Settings',
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!isSignedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    )
  }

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
      <QueryClientProvider client={queryClient}>{content}</QueryClientProvider>
    </ThemeProvider>
  )
}
