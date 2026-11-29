import { getFieldValues, isCodeOf } from './cause-chain'
import { POSTGRES_ERROR_CODES } from './codes/postgres'
import type { DriverErrorClassification } from './errors'
import { classifySqlState } from './sql-state'

export const classifyPostgres = (
  chain: object[]
): DriverErrorClassification | null => {
  const code = getFieldValues(chain, 'code').find(
    isCodeOf(POSTGRES_ERROR_CODES)
  )
  return code
    ? {
        code,
        sqlState: code,
        ...(classifySqlState(code) ?? { tag: 'DriverFailure' }),
      }
    : null
}
