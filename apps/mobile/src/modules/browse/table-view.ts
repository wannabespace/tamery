import type { PhoneDialect } from '@tamery/shared/enums/connection-type'
import { router } from 'expo-router'
import { createStore } from 'seitu'
import { useSubscription } from 'seitu/react'

import type { Condition } from '~/core/browse/conditions'
import type { Sort, TableColumn } from '~/core/browse/rows'

export interface TableView {
  conditions: Condition[]
  sort: Sort | null
}

const EMPTY_VIEW: TableView = { conditions: [], sort: null }

const views = createStore<Record<string, TableView>>({})

export const useTableView = (key: string) =>
  useSubscription(views, { selector: (all) => all[key] ?? EMPTY_VIEW })

export const updateTableView = (
  key: string,
  update: (view: TableView) => TableView
) => views.set((all) => ({ ...all, [key]: update(all[key] ?? EMPTY_VIEW) }))

interface FilterTarget {
  columns: TableColumn[]
  dialect: PhoneDialect
  viewKey: string
}

export const filterTarget = createStore<FilterTarget | null>(null)

export const openFilter = (target: FilterTarget) => {
  filterTarget.set(target)
  router.push('/filter')
}
