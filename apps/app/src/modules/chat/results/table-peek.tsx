import { HugeiconsIcon } from '@hugeicons/react'
import { DEFAULT_ROW_HEIGHT } from '@tamery/table/constants'
import { Button } from '@tamery/ui/components/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@tamery/ui/components/popover'
import { Skeleton } from '@tamery/ui/components/skeleton'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { CSSProperties, ReactElement } from 'react'

import { posthog } from '~/core/analytics/posthog'
import { history } from '~/core/auth/last-location'
import type { TableType } from '~/core/catalog/table-type'
import { tableTypeIcon } from '~/core/catalog/table-type'
import { useConnectionContext } from '~/core/connection/route'
import { resourceRowsQueryInfiniteOptions } from '~/core/queries/rows/list'
import { resourceTableColumnIdsQueryOptions } from '~/core/queries/tables/columns'
import { openTab } from '~/core/tabs/actions'
import { tabPath, tableTabId } from '~/core/tabs/ids'

import { askAboutError } from '../open-chat'
import { ToolCardHeader } from '../tools/tool-card'
import { ResultGrid } from './result-grid'

const PEEK_ROWS = 8

interface PeekTarget {
  schema: string
  table: string
  type: TableType
}

const PeekRows = ({ schema, table }: Omit<PeekTarget, 'type'>) => {
  const { connectionResource, dialect } = useConnectionContext()
  const {
    data: rows,
    error,
    isPending,
  } = useInfiniteQuery(
    resourceRowsQueryInfiniteOptions({
      connectionResource,
      limit: PEEK_ROWS,
      query: {},
      schema,
      table,
    })
  )
  const { data: columns } = useQuery({
    ...resourceTableColumnIdsQueryOptions({
      connectionResource,
      schema,
      table,
    }),
    enabled: rows?.length === 0,
    throwOnError: false,
  })
  if (isPending) {
    return (
      <div
        className="flex h-(--peek-height) flex-col gap-2 p-3"
        style={
          {
            '--peek-height': `${(PEEK_ROWS + 1) * DEFAULT_ROW_HEIGHT}px`,
          } as CSSProperties
        }
      >
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    )
  }
  if (error) {
    return (
      <div className="flex flex-col items-start gap-2 px-3 py-2.5 text-xs">
        <p>Couldn’t read this table</p>
        <p data-mask className="text-muted-foreground whitespace-pre-wrap">
          {error.message}
        </p>
        <Button
          size="xs"
          variant="outline"
          onClick={() =>
            askAboutError({
              message: error.message,
              resourceId: connectionResource.id,
              schema,
              table,
            })
          }
        >
          Ask AI
        </Button>
      </div>
    )
  }
  return (
    <ResultGrid
      chart={null}
      dialect={dialect}
      grid={{ columns: rows[0] ? Object.keys(rows[0]) : (columns ?? []), rows }}
    />
  )
}

export const TablePeek = ({
  target,
  trigger,
}: {
  target: PeekTarget
  trigger: ReactElement
}) => {
  const { connectionResource } = useConnectionContext()

  const open = () => {
    const tabId = tableTabId(target.schema, target.table)
    openTab(connectionResource.id, tabId)
    history.push(tabPath(connectionResource.id, tabId))
    posthog.capture('ai_chat_table_link_opened')
  }

  return (
    <Popover
      onOpenChange={(isOpen) =>
        isOpen && posthog.capture('ai_chat_table_peeked')
      }
    >
      <PopoverTrigger render={trigger} />
      <PopoverContent align="start" padding="none" className="w-xl">
        <div className="flex flex-col divide-y [--grid-surface:var(--popover)]">
          <ToolCardHeader
            icon={
              <HugeiconsIcon
                icon={tableTypeIcon[target.type]}
                strokeWidth={2}
              />
            }
            title={
              <span data-mask>
                <span className="text-muted-foreground">{target.schema}.</span>
                {target.table}
              </span>
            }
            actions={
              <Button size="xs" variant="ghost-muted" onClick={open}>
                Open table
              </Button>
            }
          />
          <PeekRows schema={target.schema} table={target.table} />
        </div>
      </PopoverContent>
    </Popover>
  )
}
