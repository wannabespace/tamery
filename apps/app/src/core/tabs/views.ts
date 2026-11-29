import { chatView } from '~/modules/chat/view'
import { definitionsView } from '~/modules/definitions/view'
import { runnerView } from '~/modules/runner/view'
import { tableView } from '~/modules/table/view'
import { visualizerView } from '~/modules/visualizer/view'

import { resolveTab } from './kinds'
import type { TabView } from './types'

export const tabViews: Record<string, TabView | undefined> = {
  chat: chatView,
  definitions: definitionsView,
  runner: runnerView,
  table: tableView,
  visualizer: visualizerView,
}

export const renameTabTitle = (
  resourceId: string,
  tabId: string,
  title: string
) => {
  const resolved = resolveTab(tabId, resourceId)
  return (
    !!resolved &&
    !!tabViews[resolved.kind.type]?.renameTitle?.(resolved.params, title)
  )
}
