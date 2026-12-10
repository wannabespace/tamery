import { SYNC_TYPE_LABELS, SyncType } from '@tamery/shared/enums/sync-type'
import { Stack, useLocalSearchParams } from 'expo-router'
import { Alert, View } from 'react-native'

import { getCollections } from '~/core/collections'
import {
  AVAILABILITY_LABELS,
  UNSUPPORTED_DETAILS,
} from '~/core/connection/availability'
import { forgetConnectionDetails } from '~/core/connection/save-details'
import { EmptyState } from '~/ui/empty-state'
import { GlassButton } from '~/ui/glass-button'
import { ListRow } from '~/ui/list-row'
import { ListSection } from '~/ui/list-section'
import { Screen } from '~/ui/screen'
import { StatusPill } from '~/ui/status-pill'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { DetailsForm } from './details-form'
import { getEngineLabel } from './engine-label'
import { useConnection } from './use-connection'

const TONES = {
  'needs-password': 'warning',
  'needs-string': 'warning',
  ready: 'success',
  resolving: 'mutedForeground',
  unsupported: 'mutedForeground',
} as const

export const ConnectionScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { availability, connection, string } = useConnection(id)

  if (!connection || !availability) {
    return (
      <Screen>
        <EmptyState
          description="It may have been removed from this workspace."
          icon="questionmark.circle"
          title="Connection not found"
        />
      </Screen>
    )
  }

  const { detail, label } = AVAILABILITY_LABELS[availability.status]
  const hasLocalDetails =
    string !== null &&
    (connection.syncType === SyncType.CloudWithoutConnectionString ||
      (connection.syncType === SyncType.CloudWithoutSecrets &&
        string.isPasswordPopulated))

  return (
    <Screen contentContainerStyle={{ gap: space(5), padding: space(4) }}>
      <Stack.Screen
        options={{ headerLargeTitleEnabled: false, title: connection.name }}
      />
      <ListSection>
        <ListRow
          accessory={
            <StatusPill label={label} tone={TONES[availability.status]} />
          }
          title="Status"
        />
        <ListRow
          title="Engine"
          value={getEngineLabel(connection.type, connection.provider)}
        />
        <ListRow
          monoSubtitle
          title="Address"
          value={string?.displayUrl ?? '—'}
        />
        <ListRow
          separated={false}
          title="Synced as"
          value={SYNC_TYPE_LABELS[connection.syncType]}
        />
      </ListSection>
      <Text
        size="sm"
        style={{ paddingHorizontal: space(1) }}
        tone="mutedForeground"
      >
        {availability.status === 'unsupported'
          ? UNSUPPORTED_DETAILS[availability.reason]
          : detail}
      </Text>
      {availability.status === 'needs-password' ? (
        <DetailsForm connection={connection} mode="password" />
      ) : null}
      {availability.status === 'needs-string' ? (
        <DetailsForm connection={connection} mode="string" />
      ) : null}
      {hasLocalDetails ? (
        <View>
          <GlassButton
            destructive
            label="Remove from this iPhone"
            onPress={() =>
              Alert.alert(
                'Remove from this iPhone?',
                'The details you entered on this iPhone are deleted. Your other devices keep theirs.',
                [
                  { style: 'cancel', text: 'Cancel' },
                  {
                    onPress: () =>
                      forgetConnectionDetails(
                        getCollections().connectionStringsCollection,
                        connection.id
                      ),
                    style: 'destructive',
                    text: 'Remove',
                  },
                ]
              )
            }
          />
        </View>
      ) : null}
    </Screen>
  )
}
