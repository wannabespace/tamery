import { sync as handler } from '~/modules/connections/routers/schema-notes/sync'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(handler)
