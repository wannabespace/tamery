import { COMMON_ERROR_STATUS_MAP, ORPCError } from '@orpc/client'

import * as billingErrors from './errors/billing'
import * as chatErrors from './errors/chat'
import * as connectionsErrors from './errors/connections'
import * as permissionsErrors from './errors/permissions'
import * as queriesErrors from './errors/queries'
import * as sharesErrors from './errors/shares'

export const declaredErrors = [
  ...Object.values(billingErrors),
  ...Object.values(chatErrors),
  ...Object.values(connectionsErrors),
  ...Object.values(permissionsErrors),
  ...Object.values(queriesErrors),
  ...Object.values(sharesErrors),
]

// WARN: oRPC's wire format carries no status: the API answers with this map and the app reads it, so an undeclared code answers 400 and the app takes it for a server error.
export const ERROR_STATUS: Record<string, number> = {
  ...COMMON_ERROR_STATUS_MAP,
  ...Object.fromEntries(
    declaredErrors.map(({ code, status }) => [code, status])
  ),
}

export const hasErrorCode = <
  TCode extends
    | keyof typeof COMMON_ERROR_STATUS_MAP
    | (typeof declaredErrors)[number]['code'],
>(
  error: unknown,
  code: TCode
): error is ORPCError<TCode, unknown> =>
  error instanceof ORPCError && error.code === code
