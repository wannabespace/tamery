import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { FILTERS_LIST } from '@tamery/shared/filters'
import { downloadFile, toCSV } from '@tamery/shared/format/files'
import { valueToText } from '@tamery/shared/format/value-text'
import { Effect } from 'effect'

import { resolveResource } from '~/core/agent/target'
import { posthog } from '~/core/analytics/posthog'
import { history } from '~/core/auth/last-location'
import { openTab } from '~/core/tabs/actions'
import { tabPath, tableTabId } from '~/core/tabs/ids'
import { openRunnerTab } from '~/modules/runner/new-query'
import { runnerPageStore, setQuery } from '~/modules/runner/store'
import {
  getShareRequestKey,
  shareRequests,
} from '~/modules/share/share-requests'
import { tablePageStore } from '~/modules/table/store'

import { findChatResult } from '../results/chat-results'

type Input<K extends keyof ChatTools> = ChatTools[K]['input']

const show = (resourceId: string, tabId: string) => {
  openTab(resourceId, tabId)
  history.push(tabPath(resourceId, tabId))
}

export const openStatement = Effect.fn(function* openStatement({
  statement,
  ...target
}: Input<'open_query'>) {
  const { connection, resource } = yield* resolveResource(target)
  const tabId = openRunnerTab(resource.id)
  setQuery(
    runnerPageStore({
      dialect: getDialect(connection.type),
      resourceId: resource.id,
      tabId,
    }),
    statement
  )
  show(resource.id, tabId)
})

// WARN(security): None may save or change data: each only opens or exports something.
export const appActions = {
  createShare: Effect.fn(function* createShare({
    schema,
    table,
    ...target
  }: Input<'create_share'>) {
    const { resource } = yield* resolveResource(target)
    show(resource.id, tableTabId(schema, table))
    shareRequests.set(getShareRequestKey(resource.id, schema, table))
    posthog.capture('ai_chat_app_action', { action: 'create_share' })
    const { filters } = tablePageStore({ id: resource.id, schema, table }).get()
    return { filters: filters.length, opened: true }
  }),
  exportResult: (
    messages: AppUIMessage[],
    { format, toolCallId }: Input<'export_result'>
  ) => {
    const set = findChatResult(messages, toolCallId)
    const records = set.rows.map((row) =>
      Object.fromEntries(
        set.columns.map((column, index) => [column, row[index]])
      )
    )
    if (format === 'csv') {
      downloadFile(
        toCSV(
          set.columns.map((key) => ({ key })),
          records
        ),
        'result.csv',
        'text/csv;charset=utf-8;'
      )
    } else {
      downloadFile(valueToText(records, 2), 'result.json', 'application/json')
    }
    posthog.capture('ai_chat_app_action', { action: 'export_result', format })
    return { exported: records.length }
  },
  openQuery: Effect.fn(function* openQuery(input: Input<'open_query'>) {
    yield* openStatement(input)
    posthog.capture('ai_chat_app_action', { action: 'open_query' })
    return { opened: true }
  }),
  openTable: Effect.fn(function* openTable({
    filters,
    orderBy,
    schema,
    table,
    ...target
  }: Input<'open_table'>) {
    const { resource } = yield* resolveResource(target)
    tablePageStore({ id: resource.id, schema, table }).set((state) => ({
      ...state,
      filters: filters.flatMap(({ column, operator, values }) => {
        const ref = FILTERS_LIST.find((filter) => filter.operator === operator)
        return ref ? [{ column, ref, values }] : []
      }),
      orderBy: Object.fromEntries(
        orderBy.map(({ column, direction }) => [column, direction])
      ),
    }))
    show(resource.id, tableTabId(schema, table))
    posthog.capture('ai_chat_app_action', {
      action: 'open_table',
      filters: filters.length,
    })
    return { opened: true }
  }),
}
