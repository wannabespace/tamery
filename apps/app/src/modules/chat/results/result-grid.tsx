import type { Dialect } from '@tamery/shared/enums/connection-type'
import { DEFAULT_ROW_HEIGHT } from '@tamery/table/constants'
import type { ColumnAlign } from '@tamery/ui/components/response'
import { cn } from '@tamery/ui/lib/utils'
import type { CSSProperties } from 'react'

import { LazyResultsChart } from '~/core/table/lazy-results-chart'
import type { ResultChart } from '~/core/table/result-chart'
import type { resultGrid } from '~/core/table/result-grid'
import { ResultsTable } from '~/core/table/results-table'

const MAX_VISIBLE_ROWS = 8

export const ResultGrid = ({
  aligns,
  chart,
  dialect,
  grid,
}: {
  aligns?: ColumnAlign[]
  chart: ResultChart | null
  dialect: Dialect
  grid: ReturnType<typeof resultGrid>
}) => (
  <div
    className={cn(
      'relative flex flex-col',
      chart ? 'h-56' : 'h-(--grid-height)'
    )}
    style={
      {
        '--grid-height': `${(Math.min(grid.rows.length, MAX_VISIBLE_ROWS) + 1) * DEFAULT_ROW_HEIGHT}px`,
      } as CSSProperties
    }
  >
    {chart ? (
      <LazyResultsChart chart={chart} />
    ) : (
      <ResultsTable
        aligns={aligns}
        columns={grid.columns}
        rows={grid.rows}
        dialect={dialect}
        resizable
      />
    )}
  </div>
)
