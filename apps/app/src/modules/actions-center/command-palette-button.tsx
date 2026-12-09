import { Search01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button } from '@tamery/ui/components/button'

import { ShortcutKbd } from '~/core/keyboard/shortcut-kbd'

import { actionCenterOpen } from './action-center-open'

export const CommandPaletteButton = () => (
  <Button
    size="sm"
    variant="outline-muted"
    aria-label="Search"
    onClick={() => actionCenterOpen.set(true)}
  >
    <HugeiconsIcon icon={Search01Icon} strokeWidth={2} />
    <ShortcutKbd shortcut="commandPalette" />
  </Button>
)
