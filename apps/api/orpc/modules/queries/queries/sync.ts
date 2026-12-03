import { sync as handler } from '~/modules/queries/routers/queries/sync'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(handler)
