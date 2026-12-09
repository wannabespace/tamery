import { router, useLocalSearchParams } from 'expo-router'
import { ActionSheetIOS } from 'react-native'

import { posthog } from '~/core/analytics/posthog'
import type { ConnectionString } from '~/core/connection/connection-strings'
import type { ConnectionResource } from '~/core/connection/sync'

export const useDatabase = (
  string: ConnectionString | null,
  resources: readonly ConnectionResource[]
) => {
  const { database } = useLocalSearchParams<{ database?: string }>()
  const defaultName = string?.defaultResourceName ?? null
  const names = [
    ...new Set(resources.map(({ name }) => name ?? defaultName ?? 'Default')),
  ]
  const resourceName = database ?? defaultName

  return {
    names,
    pick: () => {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          cancelButtonIndex: names.length,
          options: [...names, 'Cancel'],
          title: 'Database',
        },
        (index) => {
          const name = names[index]
          if (name) {
            void posthog.capture('database_switched')
            router.setParams({ database: name })
          }
        }
      )
    },
    resourceName,
  }
}
