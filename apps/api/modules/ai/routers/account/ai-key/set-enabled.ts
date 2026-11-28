import { type } from 'arktype'

import { aiKey } from '~/modules/billing/ai-key'
import { authMiddleware, orpc } from '~/orpc'

import { aiKeyProvider } from './provider'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(type({ enabled: 'boolean', provider: aiKeyProvider }))
  .handler(async ({ context, input }) => {
    await aiKey.setEnabled(context.user.id, input.provider, input.enabled)
  })
