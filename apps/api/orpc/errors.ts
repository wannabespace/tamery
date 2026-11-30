import { COMMON_ERROR_STATUS_MAP } from '@orpc/server'
import { declaredErrors } from '@tamery/shared/orpc-error'

// WARN: oRPC's wire format carries no status: the handler answers with this map, so an undeclared code answers 400.
export const ERROR_STATUS: Record<string, number> = {
  ...COMMON_ERROR_STATUS_MAP,
  ...Object.fromEntries(
    declaredErrors.map(({ code, status }) => [code, status])
  ),
}
