import { Stack, router } from 'expo-router'
import { useState } from 'react'

import { AVAILABILITY_LABELS } from '~/core/connection/availability'
import { EngineIcon } from '~/modules/connections/engine-icon'
import { useFirstSync } from '~/modules/session/use-first-sync'
import { useWorkspaces } from '~/modules/workspace/use-workspaces'
import { WorkspaceChip } from '~/modules/workspace/workspace-chip'
import { EmptyState } from '~/ui/empty-state'
import { ListRow } from '~/ui/list-row'
import { GroupedList } from '~/ui/list-section'
import { OfflineBanner } from '~/ui/offline-banner'
import { Skeleton } from '~/ui/skeleton'
import { StatusPill } from '~/ui/status-pill'

import { useSavedQueries } from './use-saved-queries'

const SAVED_COLLECTIONS = [
  'savedQueriesCollection',
  'connectionsResourcesCollection',
  'connectionsCollection',
] satisfies Parameters<typeof useFirstSync>[0]

export const SavedScreen = () => {
  const { active } = useWorkspaces()
  const rows = useSavedQueries(active?.id ?? null)
  const synced = useFirstSync(SAVED_COLLECTIONS)
  const [search, setSearch] = useState('')

  const needle = search.trim().toLowerCase()
  const matching = rows.filter(
    ({ query }) =>
      query.name.toLowerCase().includes(needle) ||
      query.query.toLowerCase().includes(needle)
  )

  let empty = <Skeleton rows={4} />
  if (synced) {
    empty = (
      <EmptyState
        description={
          needle
            ? 'No saved query matches your search.'
            : 'Queries you save on any device show up here, ready to run.'
        }
        icon="bookmark"
        title={needle ? 'No matches' : 'No saved queries'}
      />
    )
  }

  return (
    <>
      <Stack.SearchBar
        hideWhenScrolling={false}
        onChangeText={(event) => setSearch(event.nativeEvent.text)}
        placeholder="Search saved queries"
      />
      <GroupedList
        empty={empty}
        header={
          <>
            <OfflineBanner />
            <WorkspaceChip />
          </>
        }
        keyExtractor={({ query }) => query.id}
        renderRow={({ availability, connection, query }, separated) => (
          <ListRow
            chevron
            badge={
              availability.status === 'ready' ? undefined : (
                <StatusPill
                  label={AVAILABILITY_LABELS[availability.status].label}
                  tone="mutedForeground"
                />
              )
            }
            accessory={
              <StatusPill
                color={connection.color}
                label={connection.name}
                tone="mutedForeground"
              />
            }
            leading={
              <EngineIcon
                provider={connection.provider}
                type={connection.type}
              />
            }
            monoSubtitle
            onPress={() =>
              router.push({
                params: { id: query.id },
                pathname: '/saved/[id]',
              })
            }
            separated={separated}
            subtitle={query.query.replaceAll(/\s+/gu, ' ')}
            title={query.name}
          />
        )}
        sections={
          matching.length > 0
            ? [
                {
                  data: matching,
                  footer:
                    'Saved queries sync from your other devices. Reads run right away; a statement that changes data asks first.',
                  key: 'saved',
                },
              ]
            : []
        }
      />
    </>
  )
}
