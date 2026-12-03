import { sync as handler } from '~/modules/machines/routers/machines/sync'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(handler)
