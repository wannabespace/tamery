import { queries } from '@tamery/db/schema'

import { createUserScopedSync } from '~/orpc/lib/sync-procedures'

import { output } from '../../publisher'

export const sync = createUserScopedSync(queries, output.array())
