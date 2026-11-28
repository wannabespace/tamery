import { authMiddleware, orpc } from '~/orpc'

import { credits } from '../../../credits'

export const get = orpc
  .use(authMiddleware)
  .handler(({ context }) => credits.get(context.user.id))
