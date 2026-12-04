import { Predicate } from 'effect'

/** WARN(contract): Better Auth also answers a wrong 2FA code with 401; only a 401 with no code or `UNAUTHORIZED` means the session is gone. */
export const isSessionExpiredError = (error: unknown) =>
  (Predicate.hasProperty(error, 'status') &&
    error.status === 401 &&
    (!Predicate.hasProperty(error, 'code') || error.code === 'UNAUTHORIZED')) ||
  Predicate.isTagged(error, 'Unauthorized')
