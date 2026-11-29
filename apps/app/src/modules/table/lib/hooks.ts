import { useEffect, useRef } from 'react'

import { getValueForEditor } from '~/core/connection/utils'
import { CELL_FLASH_DURATION_MS } from '~/core/table/cell/cell'
import {
  draftKey,
  getRowKeyByPrimaryKeys,
  getRowPrimaryKeysValues,
  primaryKeysKey,
  useTableSessionStore,
} from '~/core/table/session'

export const useSyncSelectionWithRows = (
  rows: Record<string, unknown>[],
  primaryColumns: string[]
) => {
  const store = useTableSessionStore()

  useEffect(() => {
    const rowKeys = new Set(
      rows.map((row) => getRowKeyByPrimaryKeys(row, primaryColumns))
    )
    store.set((state) => ({
      ...state,
      selected: state.selected.filter((selectedRow) =>
        rowKeys.has(primaryKeysKey(selectedRow))
      ),
    }))
  }, [store, rows, primaryColumns])
}

// oxlint-disable-next-line tamery/no-comments
// null, '' and DEFAULT (`undefined`) share one editor text and must stay distinct.
export const isSameValue = (
  a: unknown,
  b: unknown,
  toText: (value: unknown) => string = getValueForEditor
) =>
  a === b ||
  (a !== null &&
    a !== undefined &&
    b !== null &&
    b !== undefined &&
    toText(a) === toText(b))

export const useFlashChangedCells = (
  rows: Record<string, unknown>[],
  primaryColumns: string[]
) => {
  const store = useTableSessionStore()
  const previousRef = useRef<Map<string, Record<string, unknown>>>(null)

  useEffect(() => {
    if (primaryColumns.length === 0) {
      return
    }
    const byKey = new Map(
      rows.map((row) => [getRowKeyByPrimaryKeys(row, primaryColumns), row])
    )
    const previous = previousRef.current
    previousRef.current = byKey
    const keys = new Set<string>()
    for (const [rowKey, row] of byKey) {
      const before = previous?.get(rowKey)
      if (!before || before === row) {
        continue
      }
      for (const column of Object.keys(row)) {
        if (!isSameValue(before[column], row[column])) {
          keys.add(
            draftKey(getRowPrimaryKeysValues(row, primaryColumns), column)
          )
        }
      }
    }
    if (keys.size > 0) {
      const flash = { at: Date.now(), keys }
      store.set((state) => ({ ...state, flash }))
      setTimeout(() => {
        store.set((state) =>
          state.flash === flash ? { ...state, flash: null } : state
        )
      }, CELL_FLASH_DURATION_MS)
    }
  }, [store, rows, primaryColumns])
}
