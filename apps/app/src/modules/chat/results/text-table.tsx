import type { ColumnAlign } from '@tamery/ui/components/response'

import { useConnectionContext } from '~/core/connection/route'
import { resultGrid } from '~/core/table/result-grid'

import { ToolCard } from '../tools/tool-card'
import { ResultGrid } from './result-grid'

export const TextTable = ({
  aligns,
  columns,
  rows,
}: {
  aligns?: ColumnAlign[]
  columns: string[]
  rows: string[][]
}) => {
  const { dialect } = useConnectionContext()
  return (
    <ToolCard>
      <ResultGrid
        aligns={aligns}
        chart={null}
        dialect={dialect}
        grid={resultGrid(
          { affectedRows: null, columns, rows, truncated: false },
          ''
        )}
      />
    </ToolCard>
  )
}
