import type { RefObject } from 'react'

import { useTypedCharacter } from '~/core/keyboard/use-typed-character'

const TAKES_TYPING =
  'input, textarea, select, [contenteditable], [role=textbox], [role=combobox], [role=grid]'

const OWN_AREAS = ['[data-slot=chat-conversation]', '[data-slot=drawer-popup]']

export const useTypeToFocus = ({
  composerRef,
  focus,
  isActive,
}: {
  composerRef: RefObject<HTMLElement | null>
  focus: () => void
  isActive: boolean
}) =>
  useTypedCharacter((event) => {
    const focused = document.activeElement
    if (
      isActive &&
      focused &&
      !event.defaultPrevented &&
      !focused.closest(TAKES_TYPING) &&
      (focused === document.body ||
        OWN_AREAS.some((area) =>
          composerRef.current?.closest(area)?.contains(focused)
        ))
    ) {
      // WARN(engine): Never preventDefault: the browser types the character into what is focused by now.
      focus()
    }
  })
