import { memoize } from 'memoza'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { posthog } from '~/core/analytics/posthog'

export const loggerOpen = memoize((resourceId: string) =>
  createWebStorageValue({
    defaultValue: false,
    key: `query-logger-open-${resourceId}`,
    schema: z.boolean(),
    type: 'localStorage',
  })
)

export const toggleLogger = (resourceId: string) => {
  loggerOpen(resourceId).set((opened) => !opened)
  posthog.capture('query_logger_toggled')
}
