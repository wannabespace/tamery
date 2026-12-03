import {
  BadRequest,
  Conflict,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc } from 'effect/rpc'
import { z } from 'zod'

import { Auth } from '../../../rpc/middleware'

export const AddSeat = Rpc.make('AddSeat', {
  error: Schema.Union([BadRequest, Conflict, NotFound, TooManyRequests]),
  payload: {
    email: Schema.Trim.pipe(
      Schema.decodeTo(
        Schema.String.check(
          Schema.isPattern(z.regexes.email),
          Schema.isMaxLength(254)
        ),
        SchemaTransformation.toLowerCase()
      )
    ),
  },
  success: Schema.Struct({
    alreadyAssigned: Schema.Boolean,
    emailed: Schema.Boolean,
  }),
}).middleware(Auth)
