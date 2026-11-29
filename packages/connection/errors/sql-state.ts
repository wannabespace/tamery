import { getCategoryTable } from './categories'

const SQL_STATES = getCategoryTable(
  {
    AccessDenied: ['42501'],
    Cancelled: ['57014', '70100'],
    Conflict: ['55P03'],
    ConnectionFailed: ['57P01', '57P02', '57P03'],
    NotFound: [
      '3D000',
      '3F000',
      '42703',
      '42704',
      '42883',
      '42P01',
      '42S02',
      '42S12',
      '42S22',
    ],
    QuerySyntaxError: ['42601'],
    Timeout: ['25P03', '25P04', '57P05'],
  },
  {
    check: ['23514'],
    foreignKey: ['23001', '23503'],
    notNull: ['23502'],
    unique: ['23505'],
  }
)

const SQL_STATE_CLASSES = getCategoryTable({
  AuthFailed: ['28'],
  Conflict: ['40'],
  ConnectionFailed: ['08'],
  ResourceLimit: ['53', '54'],
})

export const classifySqlState = (sqlState: string) =>
  SQL_STATES.get(sqlState) ??
  SQL_STATE_CLASSES.get(sqlState.slice(0, 2)) ??
  null
