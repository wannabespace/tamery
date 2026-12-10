import { createLimitWaits } from '@tamery/chat/limit-waits'
import { Schema } from 'effect'

import { persistedStore } from '../storage/persisted-store'
import { capture } from './capture'

export const limitWaits = persistedStore(
  'chat-limit-waits',
  Schema.Record(
    Schema.String,
    Schema.Struct({
      askedId: Schema.String,
      connectionResourceId: Schema.String,
      isAccepted: Schema.Boolean,
      providerId: Schema.String,
      resetsAt: Schema.NullOr(Schema.Finite),
      resumeAt: Schema.Finite,
    })
  ),
  {}
)

export const { acceptWait, getDue, stopWaiting, waitIfLimited } =
  createLimitWaits({ capture, waits: limitWaits })
