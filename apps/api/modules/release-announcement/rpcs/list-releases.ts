import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload } from '../../../rpc/middleware'

export const ListReleases = Rpc.make('ListReleases', {
  defect: RpcDefect,
  success: Schema.Array(
    Schema.Struct({
      announcement: Schema.NullOr(
        Schema.Struct({
          image: Schema.String,
          summary: Schema.NullOr(Schema.String),
        })
      ),
      body: Schema.optional(Schema.NullOr(Schema.String)),
      createdAt: Schema.String,
      id: Schema.Number,
      name: Schema.NullOr(Schema.String),
      publishedAt: Schema.NullOr(Schema.String),
      tagName: Schema.String,
    })
  ),
}).annotate(LogPayload, true)
