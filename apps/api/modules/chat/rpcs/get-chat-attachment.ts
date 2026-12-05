import { NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const GetChatAttachment = Rpc.make('GetChatAttachment', {
  defect: RpcDefect,
  error: NotFound,
  payload: { chatId: Uuid7, id: Uuid7 },
  success: Schema.String,
}).middleware(Auth)
