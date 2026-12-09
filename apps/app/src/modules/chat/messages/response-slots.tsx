import type { ResponseSlots } from '@tamery/ui/components/response'
import { useQuery } from '@tanstack/react-query'

import { tableTypeIcon } from '~/core/catalog/table-type'
import { useConnectionContext } from '~/core/connection/route'
import { resourceTablesAndSchemasQueryOptions } from '~/core/queries/tables/list'

import { TablePeek } from '../results/table-peek'
import { TextTable } from '../results/text-table'
import { SpecView } from './spec-view'

const unquote = (name: string) => name.replaceAll(/["`[\]]/gu, '')

export const useResponseSlots = (): ResponseSlots => {
  const { connectionResource } = useConnectionContext()
  const { data } = useQuery(
    resourceTablesAndSchemasQueryOptions({ connectionResource })
  )

  const findTable = (text: string) => {
    const [first, second] = unquote(text).split('.')
    const [schema, table] = second ? [first, second] : [undefined, first]
    if (!table || /\s/u.test(text)) {
      return null
    }
    for (const found of data?.schemas ?? []) {
      const match = found.tables.find(({ name }) => name === table)
      if (match && (!schema || found.name === schema)) {
        return { schema: found.name, table, type: match.type }
      }
    }
    return null
  }

  return {
    linkPreview: true,
    spec: (code) => <SpecView code={code} />,
    table: (table) => <TextTable {...table} />,
    inlineCodeAction: (text) => {
      const target = findTable(text)
      return (
        target && {
          icon: tableTypeIcon[target.type],
          render: (button) => <TablePeek target={target} trigger={button} />,
        }
      )
    },
  }
}
