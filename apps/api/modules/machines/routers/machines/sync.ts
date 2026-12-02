import { machines, machinesSelectSchema } from '@tamery/db/schema'

import { createSyncOutputSchema, createUserScopedSync } from '~/rpc/sync'

export const sync = createUserScopedSync(
  machines,
  createSyncOutputSchema(machinesSelectSchema).array()
)
