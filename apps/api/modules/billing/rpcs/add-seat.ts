import {
  BadRequest,
  Conflict,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Email } from '../../../rpc/schemas'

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
