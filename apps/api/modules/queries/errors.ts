import { Schema } from 'effect'

import type { ORPCErrorTable } from '~/platform/orpc-error'

export class SavedQueryNotFound extends Schema.TaggedError<SavedQueryNotFound>()(
  'SavedQueryNotFound',
  {}
) {}

export const queriesErrors = {
  SavedQueryNotFound: () => ({
    code: 'NOT_FOUND',
    message: 'Saved query not found',
  }),
} satisfies ORPCErrorTable
