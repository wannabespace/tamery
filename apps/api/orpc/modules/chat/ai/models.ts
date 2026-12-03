import { ChatRpcs, ListChatModels } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const models = orpc
  .use(aiPermissionsMiddleware)
  .input(ListChatModels.payloadSchema)
  .effect(function* modelsHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('ListChatModels')
    return yield* handler(input, legacyCall)
  })
