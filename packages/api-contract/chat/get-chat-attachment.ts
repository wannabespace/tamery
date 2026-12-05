import { NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const GetChatAttachment = makeRpc('GetChatAttachment', {
  error: NotFound,
  payload: { chatId: Uuid7, id: Uuid7 },
  success: Schema.String,
}).middleware(Auth)
