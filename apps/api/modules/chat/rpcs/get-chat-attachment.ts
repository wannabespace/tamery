import { NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const GetChatAttachment = Rpc.make('GetChatAttachment', {
  defect: RpcDefect,
  error: NotFound,
  payload: { chatId: Uuid7, id: Uuid7 },
  success: Schema.String,
}).middleware(Auth)
