import { SparklesIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { CommandItem, CommandShortcut } from '@tamery/ui/components/command'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import { getCapabilities } from '~/core/catalog/capabilities'
import { useConnectionContext } from '~/core/connection/route'
import { resourceEnumsQueryOptions } from '~/core/queries/enums/list'
import { runtime } from '~/core/runtime/runtime'
import { schemaNotes } from '~/core/schema-notes/notes'
import { checkOrUpgrade, usePermissions } from '~/core/user/permissions'
import { usageQueryOptions } from '~/core/user/usage'
import { useIsOnline } from '~/store'
import { plural } from '~/utils/plural'

import { useTableColumnsContext } from '../../columns'
import { useTablePageStore } from '../../store'
import { offeredFilters } from './filter-composer'

const SUMMARY_VISIBLE_MS = 6000

const summarize = (
  filters: { column: string }[],
  orderBy: Record<string, 'ASC' | 'DESC'>,
  ignored: readonly string[]
) => {
  const sorts = Object.entries(orderBy).map(
    ([column, direction]) => `${column} ${direction.toLowerCase()}`
  )
  return [
    filters.length > 0 &&
      `Applied ${plural(filters.length, 'filter')} on ${[...new Set(filters.map((filter) => filter.column))].join(', ')}`,
    sorts.length > 0 &&
      `${filters.length > 0 ? 'sorted' : 'Sorted'} by ${sorts.join(', ')}`,
    ignored.length > 0 && `Skipped ${ignored.join(', ')}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

export type FilterAi = ReturnType<typeof useFilterAi>

export const useFilterAi = ({
  inputRef,
  schema,
  table,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  schema: string
  table: string
}) => {
  const isOnline = useIsOnline()
  const { connection, connectionResource, dialect } = useConnectionContext()
  const store = useTablePageStore()
  const { columns } = useTableColumnsContext()
  const { data: enums } = useQuery(
    resourceEnumsQueryOptions({ connectionResource })
  )
  const { check } = usePermissions()
  const { data: usage } = useQuery({
    ...usageQueryOptions,
    enabled: !check('ai.filter.unlimited'),
  })
  const freeAiUsage = usage?.filters && {
    max: usage.filters.max,
    remaining: Math.max(0, usage.filters.max - usage.filters.used),
  }
  const [summary, setSummary] = useState<string | null>(null)
  const requestRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!summary) {
      return
    }

    const timer = setTimeout(() => setSummary(null), SUMMARY_VISIBLE_MS)

    return () => clearTimeout(timer)
  }, [summary])

  const {
    mutate: generateFilter,
    isPending,
    reset,
  } = useMutation({
    meta: { event: 'ai_filter_generated' },
    mutationFn: async ({
      context,
      prompt,
    }: {
      context: string
      prompt: string
      sent: Pick<ReturnType<typeof store.get>, 'filters' | 'orderBy'>
    }) => {
      requestRef.current = new AbortController()
      return rpc.GenerateFilters.call(
        {
          context: await runtime.runPromise(
            schemaNotes.inContext(context, connectionResource.id)
          ),
          prompt,
        },
        { signal: requestRef.current.signal }
      )
    },
    onSettled: () => queryClient.invalidateQueries(usageQueryOptions),
    onSuccess: (data, { sent }) => {
      const now = store.get()
      if (now.filters !== sent.filters || now.orderBy !== sent.orderBy) {
        toast.info('Your filters changed while the AI was working', {
          id: 'filters-changed',
        })
        return
      }
      const known = new Set(columns.map((column) => column.id))
      const offered = offeredFilters(dialect).flatMap((group) => group.filters)
      const filters = data.filters.flatMap(({ column, operator, values }) => {
        const ref = offered.find((filter) => filter.operator === operator)
        return ref && known.has(column)
          ? [{ column, ref, values: [...values] }]
          : []
      })
      const orderBy = Object.fromEntries(
        Object.entries(data.orderBy).filter(([column]) => known.has(column))
      )

      if (filters.length === 0 && Object.keys(orderBy).length === 0) {
        toast.info(
          data.ignored.length > 0
            ? `Couldn't filter this ${getCapabilities(dialect).names.table} by ${data.ignored.join(', ')}`
            : `Couldn't turn that into filters for this ${getCapabilities(dialect).names.table}`,
          { id: 'no-filters-or-ordering' }
        )
        return
      }

      store.set(
        (state) =>
          ({ ...state, filters, orderBy, prompt: '' }) satisfies typeof state
      )
      setSummary(summarize(filters, orderBy, data.ignored))
    },
  })

  useHotkeys(
    [
      {
        callback: () => {
          posthog.capture('ai_filter_cancelled')
          requestRef.current?.abort()
          reset()
        },
        hotkey: 'Escape',
        options: { enabled: isPending },
      },
    ],
    { target: inputRef }
  )

  const canAsk = isOnline && !isPending

  return {
    ask: (prompt: string) => {
      if (freeAiUsage?.remaining === 0) {
        checkOrUpgrade('ai.filter.unlimited')
        return
      }
      if (prompt && canAsk) {
        const current = store.get()
        const context = `
          Filters working with AND operator.
          Database engine: ${connection.type}${getCapabilities(dialect).flags.includes('ilike') ? '' : ' (no ilike operator: use like)'}
          Current filters: ${JSON.stringify(
            current.filters.map(({ column, ref, values }) => ({
              column,
              operator: ref.operator,
              values,
            }))
          )}
          Current ordering: ${JSON.stringify(current.orderBy)}
          Table name: ${table}
          Schema name: ${schema}
          Columns: ${JSON.stringify(
            columns.map((col) => ({
              comment: col.comment ?? undefined,
              default: col.defaultValue,
              id: col.id,
              isNullable: col.isNullable,
              type: col.type,
            })),
            null,
            2
          )}
          Enums: ${JSON.stringify(enums, null, 2)}
        `.trim()
        generateFilter({
          context,
          prompt: prompt.slice(0, AI_QUERY_LIMITS.prompt),
          sent: current,
        })
      }
    },
    canAsk,
    dismiss: () => setSummary(null),
    freeAiUsage,
    isOnline,
    isPending,
    summary,
  }
}

export const FilterAskAiItem = ({
  ai,
  prompt,
}: {
  ai: FilterAi
  prompt: string
}) => (
  <CommandItem
    value={`ai:${prompt.toLowerCase()}`}
    disabled={!ai.canAsk}
    onSelect={() => ai.ask(prompt)}
  >
    <HugeiconsIcon
      icon={SparklesIcon}
      strokeWidth={2}
      className="text-primary/75 size-4"
    />
    <span className="min-w-0 flex-1 truncate">Ask AI: “{prompt}”</span>
    {!ai.isOnline && <CommandShortcut>Offline</CommandShortcut>}
    {ai.isOnline && ai.freeAiUsage && (
      <CommandShortcut>
        {ai.freeAiUsage.remaining}/{ai.freeAiUsage.max} left
      </CommandShortcut>
    )}
  </CommandItem>
)
