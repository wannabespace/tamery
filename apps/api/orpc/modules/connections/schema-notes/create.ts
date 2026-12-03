import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { CreateSchemaNote } from '~/modules/connections/rpcs/create-schema-note'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(CreateSchemaNote.payloadSchema)
  .effect(function* createHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('CreateSchemaNote')
    return yield* handler(input, legacyCall)
  })
