import { createLimitWaits } from '@tamery/chat/limit-waits'
import { Schema } from 'effect'

import { persistedStore } from '../storage/persisted-store'
import { capture } from './capture'
import { ModelOptions } from './stores'

export const limitWaits = persistedStore(
  'chat-limit-waits',
  Schema.Record(
    Schema.String,
    Schema.Struct({
      answerIds: Schema.Array(Schema.String),
      askedId: Schema.String,
      connectionResourceId: Schema.String,
      isAccepted: Schema.Boolean,
      pick: Schema.Struct({ ...ModelOptions.fields, model: Schema.String }),
      providerId: Schema.String,
      resetsAt: Schema.NullOr(Schema.Finite),
      resumeAt: Schema.Finite,
    })
  ),
  {}
)

const skippedProviders = persistedStore(
  'chat-skipped-providers',
  Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Finite)),
  {}
)

export const {
  acceptWait,
  getDue,
  getSkipped,
  skipProvider,
  stopWaiting,
  waitIfLimited,
} = createLimitWaits({ capture, skipped: skippedProviders, waits: limitWaits })
