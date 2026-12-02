import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import type { SqlCatalog } from '@tamery/sql'

const asComment = (comment?: string | null) =>
  comment ? `/* ${comment.replaceAll(/\s+/gu, ' ')} */` : ''

export const catalogSummary = (catalog: SqlCatalog) => {
  const tables = catalog.schemas.flatMap((schema) =>
    schema.tables.map((table) => {
      // WARN(sync): A table line ends at its closing parenthesis; TABLE_LINE in packages/ai/features/complete-query.ts turns it into DDL.
      const inside = [
        asComment(table.comment),
        table.columns
          ?.map((column) =>
            [`${column.name} ${column.type}`, asComment(column.comment)]
              .filter(Boolean)
              .join(' ')
          )
          .join(', '),
      ]
        .filter(Boolean)
        .join(' ')
      const name = `${schema.name}.${table.name}`
      return {
        line: table.columns || table.comment ? `${name}(${inside})` : name,
        loaded: table.columns !== null,
      }
    })
  )
  const lines = [
    ...tables.filter((table) => table.loaded).map((table) => table.line),
    ...tables.filter((table) => !table.loaded).map((table) => table.line),
    ...catalog.enums.map(
      (item) => `enum ${item.name}: ${item.values.join(', ')}`
    ),
  ]
  const kept: string[] = []
  let length = 0
  for (const line of lines) {
    length += line.length + 1
    if (length > AI_QUERY_LIMITS.context) {
      break
    }
    kept.push(line)
  }
  return kept.join('\n')
}
