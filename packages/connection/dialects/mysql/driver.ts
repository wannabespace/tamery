import { createRequire } from 'node:module'

import type * as mysql2Promise from 'mysql2/promise'

export const mysql2 = createRequire(import.meta.url)(
  'mysql2/promise'
) as typeof mysql2Promise
