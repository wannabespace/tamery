import { getCategoryTable } from '../../errors/categories'
import { getFieldValues, isCodeOf } from '../../errors/cause-chain'
import type { DriverErrorClassification } from '../../errors/errors'
import type { OracleErrorCode } from './codes'
import { ORACLE_ERROR_CODES } from './codes'

const CATEGORIES = getCategoryTable<OracleErrorCode>(
  {
    AccessDenied: ['ORA-01031', 'ORA-01045'],
    AuthFailed: [
      'ORA-01005',
      'ORA-01017',
      'ORA-28000',
      'ORA-28001',
      'ORA-28040',
    ],
    Cancelled: ['ORA-01013'],
    Conflict: ['ORA-00054', 'ORA-00060', 'ORA-08177'],
    ConnectionFailed: [
      'DPI-1080',
      'NJS-500',
      'NJS-501',
      'NJS-503',
      'NJS-505',
      'NJS-506',
      'NJS-507',
      'NJS-508',
      'NJS-510',
      'NJS-511',
      'NJS-521',
      'ORA-01033',
      'ORA-01034',
      'ORA-03113',
      'ORA-03114',
      'ORA-12154',
      'ORA-12170',
      'ORA-12537',
      'ORA-12541',
    ],
    NotFound: [
      'NJS-517',
      'NJS-518',
      'NJS-519',
      'ORA-00904',
      'ORA-00942',
      'ORA-04043',
      'ORA-12505',
      'ORA-12514',
    ],
    QuerySyntaxError: ['ORA-00900', 'ORA-00933', 'ORA-00936'],
    ResourceLimit: ['ORA-00018', 'ORA-00020', 'ORA-01536', 'ORA-04031'],
    Timeout: ['DPI-1067', 'NJS-123'],
  },
  {
    check: ['ORA-02290'],
    foreignKey: ['ORA-02291', 'ORA-02292'],
    notNull: ['ORA-01400', 'ORA-01407'],
    unique: ['ORA-00001'],
  }
)

export const classifyOracle = (
  chain: object[]
): DriverErrorClassification | null => {
  const code = getFieldValues(chain, 'code').find(isCodeOf(ORACLE_ERROR_CODES))
  return code
    ? { code, ...(CATEGORIES.get(code) ?? { tag: 'DriverFailure' }) }
    : null
}
