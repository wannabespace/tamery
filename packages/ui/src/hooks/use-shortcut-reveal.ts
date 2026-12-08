import { getKeyStateTracker, useKeyHold } from '@tanstack/react-hotkeys'
import { useEffect, useState } from 'react'
import { useSubscription } from 'seitu/react'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { isMac } from '../utils/os'

const REVEAL_DELAY_MS = 800

export const shortcutRevealStore = createWebStorageValue({
  defaultValue: true,
  key: 'shortcut-reveal',
  schema: z.boolean(),
  type: 'localStorage',
})

export const isTriggerDisabled = (trigger: HTMLElement) =>
  trigger.matches(':disabled, [data-disabled], [aria-disabled=true]')

export const useShortcutReveal = (trigger: HTMLElement | null) => {
  const isEnabled = useSubscription(shortcutRevealStore)
  const isHeld = useKeyHold(isMac ? 'Meta' : 'Control')
  const [heldLongEnough, setHeldLongEnough] = useState(false)

  useEffect(() => {
    if (!isHeld || !trigger) {
      return
    }
    // WARN(race): The trigger is hit-tested once: a shortcut pressed mid-hold must end the reveal, or what it opens sits under the hints.
    const timeout = setTimeout(() => {
      const { left, top, width, height } = trigger.getBoundingClientRect()
      setHeldLongEnough(
        !isTriggerDisabled(trigger) &&
          trigger.contains(
            document.elementFromPoint(left + width / 2, top + height / 2)
          )
      )
    }, REVEAL_DELAY_MS)
    const combo = getKeyStateTracker().store.subscribe(({ heldKeys }) => {
      if (heldKeys.length > 1) {
        clearTimeout(timeout)
        setHeldLongEnough(false)
      }
    })
    return () => {
      clearTimeout(timeout)
      combo.unsubscribe()
      setHeldLongEnough(false)
    }
  }, [isHeld, trigger])

  return isEnabled && isHeld && heldLongEnough
}
