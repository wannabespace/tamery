import { AiRpcs } from '~/modules/ai/rpcs'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const list = orpc
  .use(permissionsMiddleware)
  .effect(function* listHandler() {
    const handler = yield* AiRpcs.accessHandler('ListAiProviders')
    return yield* handler(undefined, legacyCall)
  })
