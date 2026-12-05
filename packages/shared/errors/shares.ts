import { Schema } from 'effect'

import { FREE_SHARE_LIMIT_MESSAGE } from '../billing/usage'
import { withMessage } from './http'

export class FreeShareLimitReached extends Schema.TaggedError<FreeShareLimitReached>()(
  'FreeShareLimitReached',
  withMessage(FREE_SHARE_LIMIT_MESSAGE),
  { httpApiStatus: 403 }
) {}

export class ShareHostPrivate extends Schema.TaggedError<ShareHostPrivate>()(
  'ShareHostPrivate',
  withMessage(
    'Shared tables are read from Tamery’s servers, which reach only databases on the internet. This connection’s host is local or on a private network.'
  ),
  { httpApiStatus: 400 }
) {}

export class ShareHostNotFound extends Schema.TaggedError<ShareHostNotFound>()(
  'ShareHostNotFound',
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}

export class ShareLocked extends Schema.TaggedError<ShareLocked>()(
  'ShareLocked',
  withMessage('This table needs a password.'),
  { httpApiStatus: 400 }
) {}

export class ShareNotFound extends Schema.TaggedError<ShareNotFound>()(
  'ShareNotFound',
  withMessage('This table is not shared anymore.'),
  { httpApiStatus: 404 }
) {}

export class ShareNotSynced extends Schema.TaggedError<ShareNotSynced>()(
  'ShareNotSynced',
  withMessage('Only a connection synced with Full can be shared.'),
  { httpApiStatus: 400 }
) {}

export class ShareReadOnly extends Schema.TaggedError<ShareReadOnly>()(
  'ShareReadOnly',
  withMessage('Only editors can share this workspace’s tables.'),
  { httpApiStatus: 403 }
) {}

export class ShareTargetGone extends Schema.TaggedError<ShareTargetGone>()(
  'ShareTargetGone',
  withMessage('This share or its connection no longer exists.'),
  { httpApiStatus: 404 }
) {}

export class ShareUnavailable extends Schema.TaggedError<ShareUnavailable>()(
  'ShareUnavailable',
  withMessage('This table cannot be loaded right now. Try again later.'),
  { httpApiStatus: 500 }
) {}

export class ShareUnreachable extends Schema.TaggedError<ShareUnreachable>()(
  'ShareUnreachable',
  withMessage('Tamery’s servers could not read this table.'),
  { httpApiStatus: 500 }
) {}

export class TooManyPasswordAttempts extends Schema.TaggedError<TooManyPasswordAttempts>()(
  'TooManyPasswordAttempts',
  withMessage('Too many wrong passwords. Try again in a few minutes.'),
  { httpApiStatus: 400 }
) {}

export class WrongSharePassword extends Schema.TaggedError<WrongSharePassword>()(
  'WrongSharePassword',
  withMessage('That password is not right.'),
  { httpApiStatus: 400 }
) {}
