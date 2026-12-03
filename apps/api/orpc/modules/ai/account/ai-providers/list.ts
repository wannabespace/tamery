import { list as handler } from '~/modules/ai/routers/account/ai-providers/list'
import { permissionsMiddleware, orpc } from '~/orpc'

export const list = orpc
  .use(permissionsMiddleware)
  .effect(function* listHandler() {
    return yield* handler()
  })
