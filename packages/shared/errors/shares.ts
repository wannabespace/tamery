import { error } from '@orpc/contract'

import { FREE_SHARE_LIMIT_MESSAGE } from '../usage'

export class FreeShareLimitReached extends error('FORBIDDEN', {
  message: FREE_SHARE_LIMIT_MESSAGE,
}) {
  static readonly status = 403
}

export class ShareLocked extends error('LOCKED', {
  message: 'This table needs a password.',
}) {
  static readonly status = 400
}

export class ShareNotFound extends error('NOT_FOUND', {
  message: 'This table is not shared anymore.',
}) {
  static readonly status = 404
}

export class ShareNotSynced extends error('NOT_SYNCED', {
  message: 'Only a connection synced with Full can be shared.',
}) {
  static readonly status = 400
}

export class ShareReadOnly extends error('READ_ONLY', {
  message: 'Only editors can share this workspace’s tables.',
}) {
  static readonly status = 400
}

export class ShareTargetGone extends error('NOT_FOUND', {
  message: 'This share or its connection no longer exists.',
}) {
  static readonly status = 404
}

export class TooManyPasswordAttempts extends error('TOO_MANY_ATTEMPTS', {
  message: 'Too many wrong passwords. Try again in a few minutes.',
}) {
  static readonly status = 400
}

export class WrongSharePassword extends error('WRONG_PASSWORD', {
  message: 'That password is not right.',
}) {
  static readonly status = 400
}
