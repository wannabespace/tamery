import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { LogPayload, RequestLog } from '../../rpc/middleware'

export const ListReleases = Rpc.make('ListReleases', {
  success: Schema.mutable(
    Schema.Array(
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
    )
  ),
}).annotate(LogPayload, true)

export const ReleaseAnnouncementRpcs =
  RpcGroup.make(ListReleases).middleware(RequestLog)
