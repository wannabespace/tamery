import { AiModelsPayload, ChatRpcs } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const models = orpc
  .use(aiPermissionsMiddleware)
  .input(AiModelsPayload)
  .effect(function* modelsHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('ListChatModels')
    return yield* handler(input, legacyCall)
  })
