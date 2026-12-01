import type { Dialect } from '@tamery/shared/enums/connection-type'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import { dialects } from '@tamery/sql'

export const engineName = (dialect: Dialect, name: string) =>
  isSqlDialect(dialect) && dialects[dialect].nameCase === 'upper'
    ? name.toUpperCase()
    : name

export const suggestedName = (dialect: Dialect, parts: string[]) =>
  engineName(dialect, parts.join('_'))

export const submittedName = (
  dialect: Dialect,
  typed: string,
  stored: { name: string } | null
) => {
  const name = typed.trim()
  return name === stored?.name ? name : engineName(dialect, name)
}
