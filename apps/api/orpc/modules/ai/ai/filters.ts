import { filters as handler } from '~/modules/ai/routers/ai/filters'
import { FiltersPayload } from '~/modules/ai/rpcs'
import { permissionsMiddleware, orpc } from '~/orpc'

export const filters = orpc
  .use(permissionsMiddleware)
  .input(FiltersPayload)
  .effect(function* filtersHandler({ input }) {
    return yield* handler(input)
  })
