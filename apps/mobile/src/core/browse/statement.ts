import type {
  ConnectionType,
  Dialect,
} from '@tamery/shared/enums/connection-type'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { dialects, destructiveKeywords, readsOnly } from '@tamery/sql'

export type StatementCheck =
  | { kind: 'confirm'; keywords: string[] }
  | { kind: 'read' }
  | { kind: 'unsupported' }

export const canQuery = (type: ConnectionType) => isSqlDialect(getDialect(type))

export const checkStatement = (
  dialect: Dialect,
  statement: string
): StatementCheck => {
  if (!isSqlDialect(dialect)) {
    return { kind: 'unsupported' }
  }
  const spec = dialects[dialect]
  return readsOnly(statement, spec)
    ? { kind: 'read' }
    : { keywords: destructiveKeywords(statement, spec), kind: 'confirm' }
}
