import { useHotkeys } from '@tanstack/react-hotkeys'
import type { RefObject } from 'react'
import { useRef, useState } from 'react'

import type { GridColumn } from './columns'
import { glideIntoView } from './glide-into-view'
import type { ScrollToCell } from './grid'

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

// oxlint-disable-next-line tamery/no-comments
// The caller must mark the cursor's cell with `data-cursor` and pass `scrollToRef` to `Grid`, or moves never scroll.
export const useGridNavigation = ({
  columns,
  rowCount,
  scrollRef,
}: {
  columns: GridColumn[]
  rowCount: number
  scrollRef: RefObject<HTMLDivElement | null>
}) => {
  const scrollToRef = useRef<ScrollToCell>(null)
  const [position, setPosition] = useState({ column: 0, row: 0 })
  const cursor = { ...position, row: Math.min(position.row, rowCount - 1) }

  const place = (row: number, column: number) => {
    const next = {
      column: clamp(column, 0, columns.length - 1),
      row: clamp(row, 0, rowCount - 1),
    }
    setPosition(next)
    requestAnimationFrame(() => {
      const scroller = scrollRef.current
      const cell = scroller?.querySelector('[data-cursor]')
      const id = columns[next.column]?.id
      if (scroller && cell) {
        glideIntoView(scroller, cell)
      } else if (id) {
        scrollToRef.current?.(next.row, id)
      }
    })
  }

  useHotkeys(
    [
      {
        callback: () => place(cursor.row - 1, cursor.column),
        hotkey: 'ArrowUp',
      },
      {
        callback: () => place(cursor.row + 1, cursor.column),
        hotkey: 'ArrowDown',
      },
      {
        callback: () => place(cursor.row, cursor.column - 1),
        hotkey: 'ArrowLeft',
      },
      {
        callback: () => place(cursor.row, cursor.column + 1),
        hotkey: 'ArrowRight',
      },
      { callback: () => place(cursor.row, 0), hotkey: 'Home' },
      { callback: () => place(cursor.row, columns.length - 1), hotkey: 'End' },
      {
        callback: () => {
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur()
          }
        },
        hotkey: 'Escape',
      },
    ],
    { target: scrollRef }
  )

  return { cursor, place, scrollToRef }
}
