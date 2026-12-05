import { Diagnosis } from '@tamery/ai/features/diagnosis'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { RpcDefect } from '@tamery/shared/rpc'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { limited } from '@tamery/shared/schemas'
import { Schema, SchemaTransformation } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit, UserRateLimit } from '../../../rpc/middleware'

// WARN(security): The client redacts too, but no client may send a secret on to the model provider.
const redacted = (length: number) =>
  Schema.String.pipe(
    Schema.decodeTo(
      Schema.String,
      SchemaTransformation.transform({
        decode: (value) => redactSecrets(value).slice(0, length),
        encode: (value) => value,
      })
    )
  )

export const DiagnoseConnection = Rpc.make('DiagnoseConnection', {
  defect: RpcDefect,
  error: AiRequestFailed,
  payload: {
    error: redacted(4000),
    hostKind: limited(100),
    options: redacted(2000),
    passwordSet: Schema.Boolean,
    port: limited(10),
    sshEnabled: Schema.Boolean,
    type: Schema.NullOr(Schema.Enum(ConnectionType)),
    userSet: Schema.Boolean,
  },
  success: Diagnosis,
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'ai-diagnose-connection',
    limit: 30,
    window: '1 hour',
  })
