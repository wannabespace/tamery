import { router, Stack } from 'expo-router'
import { Alert, Pressable, Switch, View } from 'react-native'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { signOutOrAlert } from '~/core/auth/sign-out'
import { analyticsEnabled } from '~/core/storage/preferences'
import { Avatar } from '~/ui/avatar'
import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'
import { ListSection } from '~/ui/list-section'
import { Screen } from '~/ui/screen'
import { Text } from '~/ui/text'
import { space, useTheme } from '~/ui/theme'

import { MachinesSection } from '../machines/machines-section'
import { useSession } from '../session/use-session'
import { useWorkspaces } from '../workspace/use-workspaces'

export const SettingsScreen = () => {
  const session = useSession()
  const { active, select, workspaces } = useWorkspaces()
  const isAnalyticsOn = useSubscription(analyticsEnabled)
  const { colors } = useTheme()

  return (
    <Screen contentContainerStyle={{ gap: space(5), padding: space(4) }}>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button onPress={() => router.back()} variant="done">
          Done
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      {session.status === 'signedIn' ? (
        <View
          style={{
            alignItems: 'center',
            gap: space(2),
            paddingVertical: space(3),
          }}
        >
          <Avatar name={session.user.name} size={64} />
          <Text
            numberOfLines={2}
            size="xl"
            style={{ textAlign: 'center' }}
            weight="semibold"
          >
            {session.user.name}
          </Text>
          <Text
            numberOfLines={1}
            size="sm"
            style={{ maxWidth: '100%' }}
            tone="mutedForeground"
          >
            {session.user.email}
          </Text>
        </View>
      ) : null}
      <ListSection
        footer="Connections are listed per workspace. This choice stays on this iPhone."
        title="Workspace"
      >
        {workspaces.map((workspace, index) => (
          <ListRow
            accessory={
              workspace.id === active?.id ? (
                <Icon name="checkmark" size={18} tone="primary" />
              ) : null
            }
            key={workspace.id}
            leading={<Avatar name={workspace.name} size={36} />}
            onPress={() => select(workspace.id)}
            separated={index < workspaces.length - 1}
            subtitle={workspace.role}
            title={workspace.name}
          />
        ))}
      </ListSection>
      <MachinesSection />
      <ListSection
        footer="Counts and settings only: never connection names, queries or values."
        title="Privacy"
      >
        <ListRow
          accessory={
            <Switch
              accessibilityLabel="Share usage analytics"
              onValueChange={(enabled) => {
                analyticsEnabled.set(enabled)
                if (enabled) {
                  void posthog.capture('analytics_enabled')
                }
              }}
              trackColor={{ true: colors.primary }}
              value={isAnalyticsOn}
            />
          }
          separated={false}
          title="Share usage analytics"
        />
      </ListSection>
      <ListSection footer="Signing out removes synced data and saved passwords from this iPhone.">
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            Alert.alert(
              'Sign out?',
              'Synced data and saved passwords are removed from this iPhone.',
              [
                { style: 'cancel', text: 'Cancel' },
                {
                  onPress: () => {
                    void signOutOrAlert()
                  },
                  style: 'destructive',
                  text: 'Sign out',
                },
              ]
            )
          }}
          style={({ pressed }) => ({
            alignItems: 'center',
            backgroundColor: pressed ? colors.accent : 'transparent',
            minHeight: 52,
            justifyContent: 'center',
          })}
        >
          <Text size="base" tone="destructive" weight="medium">
            Sign out
          </Text>
        </Pressable>
      </ListSection>
    </Screen>
  )
}
