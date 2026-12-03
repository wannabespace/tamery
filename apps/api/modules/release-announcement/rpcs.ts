import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { LogPayload } from '~/rpc/middleware'

import { RequestLog } from '../../rpc/middleware'

export const Release = Schema.Struct({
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

export const ReleaseAnnouncementRpcs = RpcGroup.make(
  Rpc.make('ListReleases', {
    success: Schema.mutable(Schema.Array(Release)),
  }).annotate(LogPayload, true)
).middleware(RequestLog)
