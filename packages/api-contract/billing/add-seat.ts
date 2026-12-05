import {
  BadRequest,
  Conflict,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Email } from '@tamery/shared/schemas'
import { Schema, SchemaTransformation } from 'effect'

import { Auth } from '../middleware'

export const AddSeat = makeRpc('AddSeat', {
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
