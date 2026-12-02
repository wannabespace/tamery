import { workspaces as workspacesTable } from '@tamery/db/schema'
import { Effect } from 'effect'
import type { z } from 'zod'

import { CurrentSession } from '~/rpc/context'
import type { SyncPayload } from '~/rpc/schemas'
import { idIn, syncDiff } from '~/rpc/sync'

import { Workspaces } from '../../workspaces'
import type { output } from './events'

export const sync = Effect.fn('workspaces.sync')(function* sync(
  input: typeof SyncPayload.Type
) {
  const { user } = yield* CurrentSession
  const workspaces = yield* Workspaces
  const { updatedItems, newItems, missingIds } = yield* syncDiff({
    input,
    queries: {
      rows: (ids) => workspaces.rows(user.id, idIn(workspacesTable.id, ids)),
      versions: workspaces.versions(user.id),
    },
  })
  const syncResult: z.infer<typeof output>[] = []

  for (const item of updatedItems) {
    syncResult.push({ type: 'update', value: item })
  }

  for (const item of newItems) {
    syncResult.push({ type: 'insert', value: item })
  }

  for (const item of missingIds) {
    syncResult.push({ key: item, type: 'delete' })
  }

  return syncResult
})
