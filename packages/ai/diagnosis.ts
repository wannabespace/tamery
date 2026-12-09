import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Schema } from 'effect'

export const Diagnosis = Schema.Struct({
  explanation: Schema.String,
  /** WARN(engine): Every key required and nullable: providers reject an optional key in a structured output. */
  fix: Schema.NullOr(
    Schema.Struct({
      database: Schema.NullOr(Schema.String),
      label: Schema.String,
      port: Schema.NullOr(Schema.String),
      sshEnabled: Schema.NullOr(Schema.Boolean),
      ssl: Schema.NullOr(Schema.Literals(['off', 'on', 'unverified'])),
      type: Schema.NullOr(Schema.Literals(Object.values(ConnectionType))),
    })
  ),
  steps: Schema.mutable(Schema.Array(Schema.String)),
})
