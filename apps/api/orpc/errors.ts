import { COMMON_ERROR_STATUS_MAP } from '@orpc/server'
import { declaredErrors } from '@tamery/shared/orpc-error'

// WARN(engine): oRPC's wire format carries no status, so an undeclared code answers 400.
export const ERROR_STATUS: Record<string, number> = {
  ...COMMON_ERROR_STATUS_MAP,
  ...Object.fromEntries(
    declaredErrors.map(({ code, status }) => [code, status])
  ),
}
