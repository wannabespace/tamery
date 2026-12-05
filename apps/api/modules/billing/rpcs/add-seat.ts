import {
  BadRequest,
  Conflict,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Email } from '@tamery/shared/schemas'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const AddSeat = Rpc.make('AddSeat', {
  defect: RpcDefect,
  error: Schema.Union([BadRequest, Conflict, NotFound, TooManyRequests]),
  payload: {
    email: Schema.Trim.pipe(
      Schema.decodeTo(Email, SchemaTransformation.toLowerCase())
    ),
  },
  success: Schema.Struct({
    alreadyAssigned: Schema.Boolean,
    emailed: Schema.Boolean,
  }),
}).middleware(Auth)
