import { schemaNotes } from '@tamery/db/schema'

import { createUserScopedSync } from '~/orpc/lib/sync'

import { schemaNotesOutput } from '../../publishers'

export const sync = createUserScopedSync(schemaNotes, schemaNotesOutput.array())
