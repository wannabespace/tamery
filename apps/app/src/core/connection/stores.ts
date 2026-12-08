import { CONNECTION_RESOURCE_ROOT_SYMBOL } from '@tamery/shared/constants'
import { memoize } from 'memoza'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { connectionResourceStoreKey } from '~/core/storage/keys'
import { connectionTabType } from '~/core/tabs/types'

const schema = z
  .object({
    lastOpenedResourceName: z.string().nullable(),
  })
  .transform(({ lastOpenedResourceName }) => ({
    lastOpenedResourceName: (lastOpenedResourceName ===
    CONNECTION_RESOURCE_ROOT_SYMBOL.description
      ? CONNECTION_RESOURCE_ROOT_SYMBOL
      : lastOpenedResourceName) as
      | string
      | typeof CONNECTION_RESOURCE_ROOT_SYMBOL
      | null,
  }))

export const getConnectionStore = memoize((id: string) =>
  createWebStorageValue({
    defaultValue: { lastOpenedResourceName: null },
    key: `connection-store-${id}`,
    schema,
    type: 'localStorage',
  })
)

export const rememberOpenedResource = (
  connectionId: string,
  name: string | null
) =>
  getConnectionStore(connectionId).set((state) => ({
    ...state,
    lastOpenedResourceName: name,
  }))

const connectionResourceType = z.object({
  activeTabId: z.string().nullable(),
  showSystem: z.boolean(),
  tabs: connectionTabType.array(),
})

const connectionResourceDefaultState: z.infer<typeof connectionResourceType> = {
  activeTabId: null,
  showSystem: false,
  tabs: [],
}

export const getConnectionResourceStore = memoize((id: string) =>
  createWebStorageValue({
    defaultValue: connectionResourceDefaultState,
    key: connectionResourceStoreKey(id),
    schema: connectionResourceType,
    type: 'localStorage',
  })
)
