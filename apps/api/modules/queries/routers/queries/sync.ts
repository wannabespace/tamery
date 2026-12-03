import { queries } from '@tamery/db/schema'

import { createUserScopedSync } from '~/orpc/lib/legacy-sync'

import { output } from '../../publisher'

export const sync = createUserScopedSync(queries, output.array())
