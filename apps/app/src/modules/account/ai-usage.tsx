import { AiChat02Icon, Calendar03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'
import type { DateRange } from '@tamery/ui/components/calendar'
import { Calendar } from '@tamery/ui/components/calendar'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@tamery/ui/components/empty'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@tamery/ui/components/popover'
import { Skeleton } from '@tamery/ui/components/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@tamery/ui/components/table'
import { cn } from '@tamery/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import { endOfDay, format, parse } from 'date-fns'
import { useState } from 'react'

import { orpc } from '~/lib/orpc'

import { formatDollars } from './format-dollars'

const formatRange = (range: DateRange | undefined) => {
  if (!range?.from) {
    return 'All time'
  }
  if (!range.to) {
    return `From ${format(range.from, 'MMM d, yyyy')}`
  }
  return `${format(range.from, 'MMM d, yyyy')} to ${format(range.to, 'MMM d, yyyy')}`
}

export const AiUsage = () => {
  const [range, setRange] = useState<DateRange>()
  const {
    data: usage,
    isError,
    isPlaceholderData,
    refetch,
  } = useQuery(
    orpc.account.aiUsage.queryOptions({
      input: { from: range?.from, to: range?.to && endOfDay(range.to) },
    })
  )

  return (
    <SettingsGroup
      title="Usage"
      action={
        <Popover>
          <PopoverTrigger
            render={
              <Button variant="outline" size="sm">
                <HugeiconsIcon icon={Calendar03Icon} strokeWidth={2} />
                {formatRange(range)}
              </Button>
            }
          />
          <PopoverContent align="end" className="w-auto">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRange(undefined)}
            >
              All time
            </Button>
            <Calendar
              autoFocus
              mode="range"
              numberOfMonths={2}
              onSelect={setRange}
              selected={range}
            />
          </PopoverContent>
        </Popover>
      }
    >
      {isError && !usage && (
        <SettingsRow title="Usage didn't load">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </SettingsRow>
      )}
      {!isError && !usage && (
        <SettingsRow
          title={<Skeleton className="h-3.5 w-32" />}
          description={<Skeleton className="h-3 w-56" />}
        />
      )}
      {usage?.length === 0 && (
        <Empty size="sm">
          <EmptyHeader>
            <EmptyMedia variant="muted">
              <HugeiconsIcon icon={AiChat02Icon} strokeWidth={2} />
            </EmptyMedia>
            <EmptyTitle>No AI usage in this period</EmptyTitle>
            <EmptyDescription>
              Requests you make with AI in Tamery are counted here by month.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {usage && usage.length > 0 && (
        <Table className={cn('table-fixed', isPlaceholderData && 'opacity-50')}>
          <TableHeader>
            <TableRow>
              <TableHead>Month</TableHead>
              <TableHead className="w-1/6 text-right">Requests</TableHead>
              <TableHead className="w-1/5 text-right">Input tokens</TableHead>
              <TableHead className="w-1/5 text-right">Output tokens</TableHead>
              <TableHead className="w-1/6 text-right">Cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {usage.map((row) => (
              <TableRow key={`${row.month}:${row.ownKey}`}>
                <TableCell>
                  {format(parse(row.month, 'yyyy-MM', new Date()), 'MMMM yyyy')}
                  {row.ownKey && (
                    <span className="text-muted-foreground"> · Your key</span>
                  )}
                </TableCell>
                <TableCell variant="numeric">
                  {row.calls.toLocaleString('en-US')}
                </TableCell>
                <TableCell variant="numeric">
                  {(row.inputTokens ?? 0).toLocaleString('en-US')}
                </TableCell>
                <TableCell variant="numeric">
                  {(row.outputTokens ?? 0).toLocaleString('en-US')}
                </TableCell>
                <TableCell variant="numeric">
                  {row.cost !== null && !row.ownKey ? (
                    formatDollars(row.cost)
                  ) : (
                    <span className="text-muted-foreground">
                      {row.cost === null
                        ? 'Unknown'
                        : `≈ ${formatDollars(row.cost)}`}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SettingsGroup>
  )
}
