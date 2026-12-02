import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import { Schema } from 'effect'

export class DriverFailed extends Schema.TaggedError<DriverFailed>()(
  'DriverFailed',
  { failure: DriverErrorSchema, message: Schema.String }
) {
  static readonly status = 500
}
