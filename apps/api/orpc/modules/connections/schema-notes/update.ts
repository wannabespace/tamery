import { ConnectionsRpcs, UpdateSchemaNote } from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(UpdateSchemaNote.payloadSchema)
  .effect(function* updateHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('UpdateSchemaNote')
    return yield* handler(input, legacyCall)
  })
