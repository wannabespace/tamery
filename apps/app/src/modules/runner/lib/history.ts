import { memoize } from 'memoza'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

const entryType = z.object({
  duration: z.number(),
  error: z.string().nullable(),
  id: z.string(),
  ranAt: z.number(),
  sql: z.string(),
})

export type HistoryEntry = z.infer<typeof entryType>

const HISTORY_LIMIT = 200

const getResourceStore = memoize((resourceId: string) =>
  createWebStorageValue({
    defaultValue: [],
    key: `${resourceId}.history`,
    schema: entryType.array(),
    type: 'localStorage',
  })
)

export const runHistory = {
  add: (resourceId: string, runs: Omit<HistoryEntry, 'id'>[]) => {
    const added = runs
      .map((run) => ({ ...run, id: crypto.randomUUID() }))
      .toReversed()
    getResourceStore(resourceId).set((history) =>
      [...added, ...history].slice(0, HISTORY_LIMIT)
    )
  },
  clear: (resourceId: string) => getResourceStore(resourceId).set([]),
  get: getResourceStore,
  remove: (resourceId: string, id: string) =>
    getResourceStore(resourceId).set((history) =>
      history.filter((entry) => entry.id !== id)
    ),
}
