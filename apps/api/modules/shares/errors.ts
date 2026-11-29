import { shareAccessErrors, shareUnlockErrors } from '@tamery/shared/share'
import { FREE_SHARE_LIMIT_MESSAGE } from '@tamery/shared/usage'
import { Schema } from 'effect'

import type { ORPCErrorTable } from '~/platform/orpc-error'

export class ShareTargetGone extends Schema.TaggedError<ShareTargetGone>()(
  'ShareTargetGone',
  {}
) {}

export class ShareReadOnly extends Schema.TaggedError<ShareReadOnly>()(
  'ShareReadOnly',
  {}
) {}

export class ShareNotSynced extends Schema.TaggedError<ShareNotSynced>()(
  'ShareNotSynced',
  {}
) {}

export class FreeShareLimitReached extends Schema.TaggedError<FreeShareLimitReached>()(
  'FreeShareLimitReached',
  {}
) {}

export class ShareNotFound extends Schema.TaggedError<ShareNotFound>()(
  'ShareNotFound',
  {}
) {}

export class ShareLocked extends Schema.TaggedError<ShareLocked>()(
  'ShareLocked',
  {}
) {}

export class TooManyPasswordAttempts extends Schema.TaggedError<TooManyPasswordAttempts>()(
  'TooManyPasswordAttempts',
  {}
) {}

export class WrongSharePassword extends Schema.TaggedError<WrongSharePassword>()(
  'WrongSharePassword',
  {}
) {}

export const sharesErrors = {
  FreeShareLimitReached: () => ({
    code: 'FORBIDDEN',
    message: FREE_SHARE_LIMIT_MESSAGE,
  }),
  ShareLocked: () => ({
    code: 'LOCKED',
    message: shareAccessErrors.LOCKED.message,
  }),
  ShareNotFound: () => ({
    code: 'NOT_FOUND',
    message: shareAccessErrors.NOT_FOUND.message,
  }),
  ShareNotSynced: () => ({
    code: 'NOT_SYNCED',
    message: 'Only a connection synced with Full can be shared.',
  }),
  ShareReadOnly: () => ({
    code: 'READ_ONLY',
    message: 'Only editors can share this workspace’s tables.',
  }),
  ShareTargetGone: () => ({
    code: 'NOT_FOUND',
    message: 'This share or its connection no longer exists.',
  }),
  TooManyPasswordAttempts: () => ({
    code: 'TOO_MANY_ATTEMPTS',
    message: shareUnlockErrors.TOO_MANY_ATTEMPTS.message,
  }),
  WrongSharePassword: () => ({
    code: 'WRONG_PASSWORD',
    message: shareUnlockErrors.WRONG_PASSWORD.message,
  }),
} satisfies ORPCErrorTable
