import { Effect } from 'effect'
import { Alert, Switch, View } from 'react-native'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { signOut } from '~/core/auth/sign-out'
import { runtime } from '~/core/runtime'
import { analyticsEnabled } from '~/core/storage/preferences'
import { Avatar } from '~/ui/avatar'
import { GlassButton } from '~/ui/glass-button'
import { Icon } from '~/ui/icon'
import { ListRow } from '~/ui/list-row'
import { ListSection } from '~/ui/list-section'
import { Screen } from '~/ui/screen'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { useSession } from '../session/use-session'
import { useWorkspaces } from '../workspace/use-workspaces'

export const SettingsScreen = () => {
  const session = useSession()
  const { active, select, workspaces } = useWorkspaces()
  const isAnalyticsOn = useSubscription(analyticsEnabled)

  return (
    <Screen contentContainerStyle={{ gap: space(5), padding: space(4) }}>
      {session.status === 'signedIn' ? (
        <View
          style={{
            alignItems: 'center',
            gap: space(2),
            paddingVertical: space(3),
          }}
        >
          <Avatar name={session.user.name} size={72} />
          <Text size="xl" weight="bold">
            {session.user.name}
          </Text>
          <Text size="sm" tone="mutedForeground">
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
            leading={<Avatar name={workspace.name} size={44} />}
            onPress={() => select(workspace.id)}
            separated={index < workspaces.length - 1}
            subtitle={workspace.role}
            title={workspace.name}
          />
        ))}
      </ListSection>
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
              value={isAnalyticsOn}
            />
          }
          separated={false}
          title="Share usage analytics"
        />
      </ListSection>
      <Text size="xs" style={{ textAlign: 'center' }} tone="mutedForeground">
        Signing out removes synced data and saved passwords from this iPhone.
      </Text>
      <GlassButton
        destructive
        label="Sign out"
        onPress={() => {
          void runtime.runPromise(
            signOut().pipe(
              Effect.catchTag('KeychainLocked', (locked) =>
                Effect.sync(() =>
                  Alert.alert('Could not sign out', locked.message)
                )
              )
            )
          )
        }}
      />
    </Screen>
  )
}
