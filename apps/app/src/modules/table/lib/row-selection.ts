import type { PrimaryKeys, TableSessionState } from '~/core/table/session'
import { getRowKeyByPrimaryKeys, primaryKeysKey } from '~/core/table/session'

export const tickedRowCount = (
  selected: PrimaryKeys[],
  rows: Record<string, unknown>[],
  keys: string[]
) => {
  const selectedKeys = new Set(selected.map(primaryKeysKey))
  return rows.filter((row) =>
    selectedKeys.has(getRowKeyByPrimaryKeys(row, keys))
  ).length
}

type SelectionState = TableSessionState['selectionState']

const at = (index: number): SelectionState => ({
  anchorIndex: index,
  focusIndex: index,
})

export const rowSelection = {
  click: (
    state: TableSessionState,
    {
      isShiftHeld,
      keysInRange,
      rowIndex,
      rowKey,
    }: {
      isShiftHeld: boolean
      keysInRange: (start: number, end: number) => PrimaryKeys[]
      rowIndex: number
      rowKey: PrimaryKeys
    }
  ): TableSessionState => {
    const { lastClickedIndex } = state
    if (
      isShiftHeld &&
      lastClickedIndex !== null &&
      lastClickedIndex !== rowIndex
    ) {
      return {
        ...state,
        lastClickedIndex: rowIndex,
        selected: keysInRange(
          Math.min(lastClickedIndex, rowIndex),
          Math.max(lastClickedIndex, rowIndex)
        ),
        selectionState: { anchorIndex: lastClickedIndex, focusIndex: rowIndex },
      }
    }
    return {
      ...rowSelection.toggle(state, [rowKey]),
      lastClickedIndex: rowIndex,
      selectionState: rowSelection.has(state, rowKey)
        ? { anchorIndex: null, focusIndex: null }
        : at(rowIndex),
    }
  },
  extend: (
    state: TableSessionState,
    {
      direction,
      keysInRange,
      rowCount,
    }: {
      direction: 'up' | 'down'
      keysInRange: (start: number, end: number) => PrimaryKeys[]
      rowCount: number
    }
  ): TableSessionState => {
    const { anchorIndex, focusIndex } = state.selectionState
    if (rowCount === 0) {
      return state
    }
    if (anchorIndex === null || focusIndex === null) {
      const index = direction === 'down' ? 0 : rowCount - 1
      return {
        ...state,
        selected: keysInRange(index, index),
        selectionState: at(index),
      }
    }
    const focus = Math.max(
      0,
      Math.min(focusIndex + (direction === 'down' ? 1 : -1), rowCount - 1)
    )
    if (focus === focusIndex) {
      return state
    }
    return {
      ...state,
      selected: keysInRange(
        Math.min(anchorIndex, focus),
        Math.max(anchorIndex, focus)
      ),
      selectionState: { anchorIndex, focusIndex: focus },
    }
  },
  has: (state: TableSessionState, rowKey: PrimaryKeys) => {
    const key = primaryKeysKey(rowKey)
    return state.selected.some((row) => primaryKeysKey(row) === key)
  },
  toggle: (
    state: TableSessionState,
    rowKeys: PrimaryKeys[]
  ): TableSessionState => {
    const selectedKeys = new Set(state.selected.map(primaryKeysKey))
    const toggledKeys = new Set(rowKeys.map(primaryKeysKey))
    return {
      ...state,
      selected: toggledKeys.isSubsetOf(selectedKeys)
        ? state.selected.filter((row) => !toggledKeys.has(primaryKeysKey(row)))
        : [
            ...state.selected,
            ...rowKeys.filter((row) => !selectedKeys.has(primaryKeysKey(row))),
          ],
    }
  },
}
