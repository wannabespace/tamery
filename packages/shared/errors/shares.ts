import { Schema } from 'effect'

import { FREE_SHARE_LIMIT_MESSAGE } from '../usage'
import { withMessage } from './http'

export class FreeShareLimitReached extends Schema.TaggedError<FreeShareLimitReached>()(
  'FreeShareLimitReached',
  withMessage(FREE_SHARE_LIMIT_MESSAGE)
) {
  static readonly status = 403
}

export class ShareHostPrivate extends Schema.TaggedError<ShareHostPrivate>()(
  'ShareHostPrivate',
  withMessage(
    'Shared tables are read from Tamery’s servers, which reach only databases on the internet. This connection’s host is local or on a private network.'
  )
) {
  static readonly status = 500
}

export class ShareLocked extends Schema.TaggedError<ShareLocked>()(
  'ShareLocked',
  withMessage('This table needs a password.')
) {
  static readonly status = 400
}

export class ShareNotFound extends Schema.TaggedError<ShareNotFound>()(
  'ShareNotFound',
  withMessage('This table is not shared anymore.')
) {
  static readonly status = 404
}

export class ShareNotSynced extends Schema.TaggedError<ShareNotSynced>()(
  'ShareNotSynced',
  withMessage('Only a connection synced with Full can be shared.')
) {
  static readonly status = 400
}

export class ShareReadOnly extends Schema.TaggedError<ShareReadOnly>()(
  'ShareReadOnly',
  withMessage('Only editors can share this workspace’s tables.')
) {
  static readonly status = 403
}

export class ShareTargetGone extends Schema.TaggedError<ShareTargetGone>()(
  'ShareTargetGone',
  withMessage('This share or its connection no longer exists.')
) {
  static readonly status = 404
}

export class ShareUnavailable extends Schema.TaggedError<ShareUnavailable>()(
  'ShareUnavailable',
  withMessage('This table cannot be loaded right now. Try again later.')
) {
  static readonly status = 500
}

export class ShareUnreachable extends Schema.TaggedError<ShareUnreachable>()(
  'ShareUnreachable',
  withMessage('Tamery’s servers could not read this table.')
) {
  static readonly status = 500
}

export class TooManyPasswordAttempts extends Schema.TaggedError<TooManyPasswordAttempts>()(
  'TooManyPasswordAttempts',
  withMessage('Too many wrong passwords. Try again in a few minutes.')
) {
  static readonly status = 400
}

export class WrongSharePassword extends Schema.TaggedError<WrongSharePassword>()(
  'WrongSharePassword',
  withMessage('That password is not right.')
) {
  static readonly status = 400
}
