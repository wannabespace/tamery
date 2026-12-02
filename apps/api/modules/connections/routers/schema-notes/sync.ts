import { schemaNotes } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

import { schemaNotesOutput } from '../../publishers'

export const sync = createUserScopedSync(schemaNotes, schemaNotesOutput.array())
