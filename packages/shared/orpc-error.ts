import { ORPCError } from '@orpc/client'
import type { COMMON_ERROR_STATUS_MAP } from '@orpc/client'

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

export const hasErrorCode = <
  TCode extends
    | keyof typeof COMMON_ERROR_STATUS_MAP
    | (typeof declaredErrors)[number]['code'],
>(
  error: unknown,
  code: TCode
): error is ORPCError<TCode, unknown> =>
  error instanceof ORPCError && error.code === code
