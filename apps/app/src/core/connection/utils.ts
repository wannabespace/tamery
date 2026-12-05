import { readConnectionString } from '@tamery/connection/parse-connection-string'
import { valueToText } from '@tamery/shared/format/value-text'
import { SafeURL } from '@tamery/shared/net/safe-url'

export const DEFAULT_PAGE_LIMIT = 100

export const getValueForEditor = (value: unknown) => valueToText(value, 2)

export const wrapExplainQuery = (query: string) => {
  const trimmedQuery = query.trim().toLowerCase()
  return trimmedQuery.startsWith('explain') ? query : `EXPLAIN ${query.trim()}`
}

export const getConnectionStringToShow = (
  connectionString: string,
  {
    withPathname = false,
    withProtocol = false,
  }: { withPathname?: boolean; withProtocol?: boolean } = {}
) => {
  const parsed = new SafeURL(connectionString)
  const { database } = readConnectionString(connectionString)
  return `${withProtocol ? `${parsed.protocol}//` : ''}${parsed.host}${withPathname && database ? `/${database}` : ''}`
}

export const groupInSchema = <T extends { schema: string }, G>(
  items: T[],
  schema: string | undefined,
  {
    key,
    merge,
    seed,
  }: {
    key: (item: T) => string
    merge: (group: G, item: T) => void
    seed: (item: T) => G
  }
) => {
  const grouped = new Map<string, G>()

  for (const item of items) {
    if (item.schema !== schema) {
      continue
    }
    const id = key(item)
    const group = grouped.get(id) ?? seed(item)

    merge(group, item)
    grouped.set(id, group)
  }

  return [...grouped.values()]
}
