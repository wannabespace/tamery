import { Key01Icon, Link01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatToolPart } from '@tamery/chat/tool-part'
import { valueToText } from '@tamery/shared/format/value-text'
import { Item } from '@tamery/ui/components/item'
import { Effect } from 'effect'
import { z } from 'zod'

import type { AgentTarget } from '~/core/agent/target'
import { resolveResource } from '~/core/agent/target'
import { posthog } from '~/core/analytics/posthog'
import { history } from '~/core/auth/last-location'
import type { TableType } from '~/core/catalog/table-type'
import { tableTypeIcon } from '~/core/catalog/table-type'
import { openTab } from '~/core/tabs/actions'
import { tabPath, tableTabId } from '~/core/tabs/ids'

const describedTable = z.object({
  columns: z
    .object({
      name: z.string(),
      nullable: z.boolean(),
      type: z.string(),
    })
    .array(),
  constraints: z
    .object({
      columns: z.array(z.string()),
      references: z.looseObject({}).optional(),
      type: z.string().optional(),
    })
    .array(),
})

const tableType = z.enum(['table', 'view', 'materialized view'])

const listedTables = z.object({
  schemas: z
    .object({
      name: z.string(),
      tables: z.object({ name: z.string(), type: tableType }).array(),
    })
    .array(),
})

const schemaMatches = z.object({
  columns: z
    .object({
      column: z.string(),
      schema: z.string(),
      table: z.string(),
      type: z.string(),
    })
    .array(),
  tables: z
    .object({ schema: z.string(), table: z.string(), type: tableType })
    .array(),
})

const columnValues = z.object({
  values: z.object({ count: z.number(), value: z.unknown() }).array(),
})

type Constraint = z.infer<typeof describedTable>['constraints'][number]

interface TableRow {
  schema: string
  table: string
  type: TableType
}

const ColumnRow = ({
  column,
  foreign,
  primary,
}: {
  column: z.infer<typeof describedTable>['columns'][number]
  foreign: boolean
  primary: boolean
}) => (
  <li className="flex h-6 items-center gap-1.5 text-xs">
    {primary && (
      <HugeiconsIcon
        icon={Key01Icon}
        strokeWidth={2}
        className="text-primary size-3 shrink-0"
      />
    )}
    {!primary && foreign && (
      <HugeiconsIcon
        icon={Link01Icon}
        strokeWidth={2}
        className="text-muted-foreground/70 size-3 shrink-0"
      />
    )}
    <span data-mask className="truncate font-mono">
      {column.name}
    </span>
    <span
      data-mask
      className="text-muted-foreground/70 ml-auto max-w-[45%] shrink-0 truncate font-mono"
    >
      {column.type}
      {column.nullable && '?'}
    </span>
  </li>
)

const TableRows = ({
  tables,
  target,
  tool,
}: {
  tables: TableRow[]
  target: AgentTarget
  tool: ChatToolPart['type']
}) => {
  const open = ({ schema, table }: TableRow) => {
    const { resource } = Effect.runSync(resolveResource(target))
    const tabId = tableTabId(schema, table)
    openTab(resource.id, tabId)
    history.push(tabPath(resource.id, tabId))
    posthog.capture('ai_chat_lookup_table_opened', { tool })
  }
  return (
    <ul className="-mx-1.5 flex flex-col">
      {tables.map((row) => (
        <li key={`${row.schema}.${row.table}`} className="flex">
          <Item
            size="2xs"
            // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- Item renders the row's names inside this button
            render={<button type="button" />}
            onClick={() => open(row)}
          >
            <HugeiconsIcon
              icon={tableTypeIcon[row.type]}
              strokeWidth={2}
              className="text-muted-foreground size-3.5 shrink-0"
            />
            <span data-mask className="truncate">
              {row.table}
            </span>
            <span data-mask className="text-muted-foreground/70 truncate">
              {row.schema}
            </span>
          </Item>
        </li>
      ))}
    </ul>
  )
}

export const getLookupDetail = (part: ChatToolPart) => {
  if (part.state !== 'output-available') {
    return null
  }
  switch (part.type) {
    case 'tool-describe_table': {
      const parsed = describedTable.safeParse(part.output)
      if (!parsed.success) {
        return null
      }
      const described = parsed.data
      const { constraints } = described
      const keyed = (isKey: (constraint: Constraint) => boolean) =>
        new Set(constraints.filter(isKey).flatMap(({ columns }) => columns))
      const primary = keyed((constraint) => constraint.type === 'PRIMARY KEY')
      const foreign = keyed((constraint) => !!constraint.references)
      return (
        <ul className="flex flex-col">
          {described.columns.map((column) => (
            <ColumnRow
              key={column.name}
              column={column}
              foreign={foreign.has(column.name)}
              primary={primary.has(column.name)}
            />
          ))}
        </ul>
      )
    }
    case 'tool-list_tables': {
      const parsed = listedTables.safeParse(part.output)
      if (!parsed.success) {
        return null
      }
      const listed = parsed.data
      return (
        <TableRows
          target={part.input}
          tool={part.type}
          tables={listed.schemas.flatMap(({ name, tables }) =>
            tables.map((table) => ({
              schema: name,
              table: table.name,
              type: table.type,
            }))
          )}
        />
      )
    }
    case 'tool-search_schema': {
      const parsed = schemaMatches.safeParse(part.output)
      if (!parsed.success) {
        return null
      }
      const found = parsed.data
      return (
        <>
          {found.tables.length > 0 && (
            <TableRows
              target={part.input}
              tool={part.type}
              tables={found.tables}
            />
          )}
          {found.columns.length > 0 && (
            <ul className="flex flex-col">
              {found.columns.map((column) => (
                <li
                  key={`${column.schema}.${column.table}.${column.column}`}
                  className="flex h-6 items-center gap-1.5 text-xs"
                >
                  <span data-mask className="truncate font-mono">
                    {column.table}.{column.column}
                  </span>
                  <span
                    data-mask
                    className="text-muted-foreground/70 ml-auto shrink-0 truncate font-mono"
                  >
                    {column.type}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )
    }
    case 'tool-column_values': {
      const parsed = columnValues.safeParse(part.output)
      if (!parsed.success || parsed.data.values.length === 0) {
        return null
      }
      const read = parsed.data
      return (
        <ul className="flex flex-col">
          {read.values.map(({ count, value }) => (
            <li
              key={valueToText(value)}
              className="flex h-6 items-center gap-1.5 text-xs"
            >
              <span data-mask className="truncate font-mono">
                {value === null ? 'NULL' : valueToText(value)}
              </span>
              <span className="text-muted-foreground/70 ml-auto shrink-0 tabular-nums">
                {count.toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )
    }
    default: {
      return null
    }
  }
}
