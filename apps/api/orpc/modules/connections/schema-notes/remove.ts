import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { RemoveSchemaNote } from '~/modules/connections/rpcs/remove-schema-note'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveSchemaNote.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('RemoveSchemaNote')
    return yield* handler(input, legacyCall)
  })
