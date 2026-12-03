import {
  ConnectionsRpcs,
  SchemaNotesCreatePayload,
} from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(SchemaNotesCreatePayload)
  .effect(function* createHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('CreateSchemaNote')
    return yield* handler(input, legacyCall)
  })
