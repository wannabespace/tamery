import { getFieldValues, isCodeOf } from '../../errors/cause-chain'
import type { DriverErrorClassification } from '../../errors/errors'
import { classifySqlState } from '../../errors/sql-state'
import { POSTGRES_ERROR_CODES } from './codes'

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
