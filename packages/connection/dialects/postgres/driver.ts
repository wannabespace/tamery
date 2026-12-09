import { createRequire } from 'node:module'

import type * as PgModule from 'pg'

export const pg = createRequire(import.meta.url)('pg') as typeof PgModule
