import { ChatRpcs } from '~/modules/chat/rpcs'
import { ListChatModels } from '~/modules/chat/rpcs/list-chat-models'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const models = orpc
  .use(aiPermissionsMiddleware)
  .input(ListChatModels.payloadSchema)
  .effect(function* modelsHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('ListChatModels')
    return yield* handler(input, legacyCall)
  })
