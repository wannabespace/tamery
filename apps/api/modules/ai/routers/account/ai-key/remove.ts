import { type } from 'arktype'

import { aiKey } from '~/modules/billing/ai-key'
import { authMiddleware, orpc } from '~/orpc'

import { aiKeyProvider } from './provider'

export const remove = orpc
  .use(authMiddleware)
  .input(type({ provider: aiKeyProvider }))
  .handler(async ({ context, input }) => {
    await aiKey.remove(context.user.id, input.provider)
  })
