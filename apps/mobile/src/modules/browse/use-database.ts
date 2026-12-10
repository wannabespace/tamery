import { router, useLocalSearchParams } from 'expo-router'
import { ActionSheetIOS } from 'react-native'

import { posthog } from '~/core/analytics/posthog'
import { getDatabaseChoices } from '~/core/browse/databases'
import type { ConnectionString } from '~/core/connection/connection-strings'
import type { ConnectionResource } from '~/core/connection/sync'

export const useDatabase = (
  string: ConnectionString | null,
  resources: readonly ConnectionResource[]
) => {
  const { database } = useLocalSearchParams<{ database?: string }>()
  const defaultName = string?.defaultResourceName ?? null
  const choices = getDatabaseChoices(resources, defaultName)
  const resourceName = database ?? defaultName

  return {
    choices,
    pick: () => {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          cancelButtonIndex: choices.length,
          options: [...choices.map(({ label }) => label), 'Cancel'],
          title: 'Database',
        },
        (index) => {
          const choice = choices[index]
          if (choice) {
            void posthog.capture('database_switched')
            router.setParams({ database: choice.name ?? undefined })
          }
        }
      )
    },
    resourceName,
  }
}
