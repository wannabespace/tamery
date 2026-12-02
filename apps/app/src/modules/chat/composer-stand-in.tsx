import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from '@tamery/ui/components/input-group'
import { cn } from '@tamery/ui/lib/utils'
import type { ComponentProps } from 'react'

import { CHAT_COLUMN } from './chat-column'

export const CHAT_LAYOUT = 'flex min-h-0 flex-1 flex-col'

export const CHAT_EMPTY_LAYOUT = 'overflow-y-auto before:flex-2 after:flex-3'

export const CHAT_COMPOSER_FORM = 'relative shrink-0 px-3 py-2'

export const CHAT_COMPOSER_FIELD = 'relative flex w-full'

export const CHAT_PLACEHOLDER =
  'Ask, @ to mention, / for commands, ! to run SQL'

export const ComposerTextarea = (props: ComponentProps<'textarea'>) => (
  <InputGroupTextarea
    data-mask
    aria-label="Message"
    rows={2}
    className="relative field-sizing-content max-h-64 min-h-14 px-3 pt-2.5"
    {...props}
  />
)

export const ChatIntroHeading = () => (
  <h2
    className={cn(
      CHAT_COLUMN,
      'px-4 pb-7 text-center text-3xl font-medium tracking-tight text-balance'
    )}
  >
    What should we look into?
  </h2>
)

// WARN(contract): Hook-free: the boot shell renders it in Node.
export const ComposerStandIn = (props: ComponentProps<'textarea'>) => (
  <div className={cn(CHAT_LAYOUT, CHAT_EMPTY_LAYOUT)}>
    <ChatIntroHeading />
    <div className={cn(CHAT_COLUMN, CHAT_COMPOSER_FORM)}>
      <InputGroup variant="composer">
        <div className={CHAT_COMPOSER_FIELD}>
          <ComposerTextarea placeholder={CHAT_PLACEHOLDER} {...props} />
        </div>
        <InputGroupAddon align="block-end">
          <div className="h-6" />
        </InputGroupAddon>
      </InputGroup>
    </div>
  </div>
)

const shellComposer = () =>
  document.querySelector<HTMLTextAreaElement>(
    '.shell-chat [data-shell-composer]'
  )

let typedInto: {
  chatId: string | null
  textarea: HTMLTextAreaElement | null
} | null = null

const currentStandIn = (chatId: string) => {
  const held = typedInto ?? { chatId: null, textarea: shellComposer() }
  return held.chatId === null || held.chatId === chatId ? held.textarea : null
}

// WARN(race): Call before the boot shell goes: its textarea still holds what was typed.
export const holdShellComposer = () => {
  typedInto = { chatId: null, textarea: shellComposer() }
}

export const adoptStandIn =
  (chatId: string, draft: string) => (textarea: HTMLTextAreaElement | null) => {
    if (!textarea) {
      return
    }
    textarea.value = currentStandIn(chatId)?.value || draft
    typedInto = { chatId, textarea }
    textarea.focus()
    textarea.setSelectionRange(textarea.value.length, textarea.value.length)
  }

// WARN(contract): `||`, not `??`: empty text must not beat a saved draft.
export const standInText = (chatId: string) =>
  currentStandIn(chatId)?.value || null

export const releaseStandIn = () => {
  typedInto = { chatId: null, textarea: null }
}
