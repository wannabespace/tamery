import type { Panel } from '~/core/shell/panels'

import { Navigator } from './navigator'
import { navigatorOpenValue } from './stores'

export const navigatorPanel: Panel = {
  Component: Navigator,
  // WARN(sync): Keep in sync with settingsSidebarClassName's width in shell.tsx.
  defaultSize: 280,
  id: 'navigator',
  label: 'navigator',
  maxSize: '50%',
  minSize: 220,
  open: () => navigatorOpenValue,
  region: 'left',
}
