import { NotFound } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const GetChatAttachment = Rpc.make('GetChatAttachment', {
  error: NotFound,
  payload: { chatId: Uuid7, id: Uuid7 },
  success: Schema.String,
}).middleware(Auth)
