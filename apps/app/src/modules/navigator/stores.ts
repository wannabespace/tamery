import { memoize } from 'memoza'
import { createRef } from 'react'
import { createStore } from 'seitu'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { posthog } from '~/core/analytics/posthog'
import { resolveTab, schemaItems } from '~/core/tabs/kinds'
import { chatTab } from '~/modules/chat/tab'

export const navigatorOpenValue = createWebStorageValue({
  defaultValue: true,
  key: 'navigator-open',
  schema: z.boolean(),
  type: 'localStorage',
})

export const createViewDialogRef = createRef<{
  create: (schema?: string) => void
}>()

export const toggleNavigator = () => {
  navigatorOpenValue.set((open) => !open)
  posthog.capture('navigator_toggled')
}

const tableRefType = z.object({
  schema: z.string(),
  table: z.string(),
})

export const navigatorStore = memoize((resourceId: string) =>
  createWebStorageValue({
    defaultValue: {
      pinnedTables: [],
      tablesSearch: '',
      tablesTreeOpenedSchemas: null,
    },
    key: `navigator-${resourceId}`,
    schema: z.object({
      pinnedTables: tableRefType.array(),
      tablesSearch: z.string(),
      tablesTreeOpenedSchemas: z.array(z.string()).nullable(),
    }),
    type: 'localStorage',
  })
)

export type NavigatorMode = 'tables' | 'definitions' | 'chats'

const getNavigatorSection = (
  resourceId: string,
  tabId?: string
): NavigatorMode => {
  if (tabId && resolveTab(tabId, resourceId)?.kind === chatTab) {
    return 'chats'
  }
  return schemaItems.some((item) => item.tabId === tabId)
    ? 'definitions'
    : 'tables'
}

export const getNavigatorStore = memoize(
  (resourceId: string, activeTabId?: string) =>
    createStore<NavigatorMode>(getNavigatorSection(resourceId, activeTabId)),
  { cacheKey: (resourceId) => resourceId }
)
