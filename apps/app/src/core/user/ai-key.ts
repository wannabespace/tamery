import { useQuery } from '@tanstack/react-query'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { useIsSignedIn } from '~/lib/auth'
import { orpc } from '~/lib/orpc'

export const dictationModelValue = createWebStorageValue({
  defaultValue: null,
  key: 'dictation-model',
  schema: z.string().nullable(),
  type: 'localStorage',
})

export const aiKeysQueryOptions = orpc.account.aiKey.list.queryOptions()

export const useAiKeys = () => {
  const isSignedIn = useIsSignedIn()
  const { data, isLoading } = useQuery({
    ...aiKeysQueryOptions,
    enabled: isSignedIn,
  })
  return { aiKeys: data ?? [], isLoading }
}
