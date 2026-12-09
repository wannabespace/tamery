import { AI_MEMORY_LIMIT } from '@tamery/ai/memory'
import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const SetAiMemory = makeRpc('SetAiMemory', {
  payload: {
    memory: Schema.String.check(Schema.isMaxLength(AI_MEMORY_LIMIT)),
  },
}).middleware(Auth)
