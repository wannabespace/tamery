import type { GridRow } from '@tamery/table'
import { copy } from '@tamery/ui/lib/copy'
import { tsvFormatRows, tsvParseRows } from 'd3-dsv'

import { createTransformer } from '~/core/transformers/create-transformer'
import { posthog } from '~/lib/posthog'

import type { Column } from './cell/utils'
import type { CellPosition, DataGridCell, GridCursor } from './cursor'
import { getRange } from './cursor'

// oxlint-disable-next-line tamery/no-comments
// A single cell copies its raw text, whose newlines and quotes would read back as a block; paste matches it to keep one value.
let copiedCell: string | null = null

const pasted = (
  cell: DataGridCell,
  text: string
): [DataGridCell, string | null] => [
  cell,
  text === '' && cell.column.isNullable ? null : text,
]

export const gridClipboard = (
  cursor: GridCursor,
  {
    cellAt,
    columns,
    rows,
    writeAll,
  }: {
    cellAt: (position: CellPosition) => DataGridCell | null
    columns: Column[]
    rows: GridRow[]
    writeAll: (writes: [DataGridCell, string | null][]) => void
  }
) => {
  const { getIndex, store } = cursor

  const getText = (cell: DataGridCell) => {
    const value = cursor.getValue(cell)
    return value === null || value === undefined
      ? ''
      : createTransformer(cursor.dialect, cell.column)
          .fromConnection(value)
          .toRaw()
  }

  const pasteBlock = (block: string[][], at: CellPosition) => {
    const range = getRange(store.get(), getIndex)
    const top = range?.top ?? at.row
    const left = range?.left ?? getIndex(at.column)
    const writes: [DataGridCell, string | null][] = []
    for (const [rowOffset, values] of block.entries()) {
      for (const [columnOffset, value] of values.entries()) {
        const cell = cellAt({
          column: columns[left + columnOffset]?.id ?? '',
          row: top + rowOffset,
        })
        if (cell) {
          writes.push(pasted(cell, value))
        }
      }
    }
    writeAll(writes)
    const corner = columns[left]
    const end =
      columns[
        Math.min(
          left + Math.max(...block.map((values) => values.length)) - 1,
          columns.length - 1
        )
      ]
    if (corner && end) {
      store.set((state) => ({
        ...state,
        anchor: { column: corner.id, row: top },
        cursor: {
          column: end.id,
          row: Math.min(top + block.length - 1, rows.length - 1),
        },
      }))
    }
  }

  return {
    copy: () => {
      const cells = cursor.selection()
      const [only, ...rest] = cells.flat()
      posthog.capture('cells_copied', { count: rest.length + 1 })
      if (only && rest.length === 0) {
        copiedCell = getText(only)
        copy(copiedCell, 'Cell value copied')
        return
      }
      copiedCell = null
      copy(
        tsvFormatRows(cells.map((row) => row.map(getText))),
        `${rest.length + 1} cells copied`
      )
    },
    paste: (text: string) => {
      const block = text === copiedCell ? [[text]] : tsvParseRows(text)
      const at = store.get().cursor
      const [first] = block
      if (!at || !first) {
        return
      }
      posthog.capture('cells_pasted', { rows: block.length })
      if (block.length > 1 || first.length > 1) {
        pasteBlock(block, at)
        return
      }
      const value = first[0] ?? ''
      if (
        value &&
        !getRange(store.get(), getIndex) &&
        cursor.current()?.column.uiType !== 'boolean'
      ) {
        cursor.edit(value)
        cursor.commit()
        return
      }
      writeAll(
        cursor
          .selection()
          .flat()
          .map((cell) => pasted(cell, value))
      )
    },
  }
}
