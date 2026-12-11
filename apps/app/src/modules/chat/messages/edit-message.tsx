import { Button } from '@tamery/ui/components/button'
import { InputGroup, InputGroupAddon } from '@tamery/ui/components/input-group'
import { useRef, useState } from 'react'

import { CHAT_COMPOSER_FIELD, ComposerTextarea } from '../composer-stand-in'
import { MentionHighlight } from '../mentions/mention-highlight'
import type { PromptMention } from '../mentions/prompt-mentions'
import { usePromptMentions } from '../mentions/prompt-mentions'
import { PromptMenu } from '../mentions/prompt-menu'

export const EditMessage = ({
  initial,
  isWorking,
  onCancel,
  onSave,
  replacesLater,
}: {
  initial: string
  isWorking: boolean
  onCancel: () => void
  onSave: (text: string, mentions: PromptMention[]) => void
  replacesLater: boolean
}) => {
  const [value, setValue] = useState(initial)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const highlightRef = useRef<HTMLDivElement>(null)
  const menu = usePromptMentions({
    commands: false,
    setValue,
    textareaRef,
    value,
  })
  const text = value.trim()
  const canSave = !!text && !isWorking
  const save = () => {
    if (text === initial.trim()) {
      onCancel()
    } else if (canSave) {
      onSave(text, menu.sentMentions())
    }
  }
  return (
    <div className="relative w-full">
      <PromptMenu menu={menu} />
      <InputGroup variant="composer">
        <div className={CHAT_COMPOSER_FIELD}>
          <MentionHighlight
            ref={highlightRef}
            labels={menu.sentMentions().map(({ label }) => label)}
            value={value}
          />
          <ComposerTextarea
            ref={textareaRef}
            autoFocus
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a multi-line message box whose popup is the mention menu
            role="combobox"
            aria-label="Edit message"
            aria-autocomplete="list"
            aria-controls={menu.listId}
            aria-expanded={menu.isOpen}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onScroll={(event) => {
              if (highlightRef.current) {
                highlightRef.current.scrollTop = event.currentTarget.scrollTop
              }
            }}
            onSelect={(event) => menu.onSelect(event)}
            onFocus={(event) =>
              event.target.setSelectionRange(
                event.target.value.length,
                event.target.value.length
              )
            }
            onKeyDown={(event) => {
              if (menu.onKeyDown(event)) {
                return
              }
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                onCancel()
              } else if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault()
                save()
              }
            }}
          />
        </div>
        <InputGroupAddon align="block-end">
          <div className="ml-auto flex items-center gap-1">
            {replacesLater && (
              <span className="text-muted-foreground mr-1 text-xs">
                Replaces the messages after it
              </span>
            )}
            <Button variant="ghost" size="xs" onClick={onCancel}>
              Cancel
            </Button>
            <Button size="xs" disabled={!canSave} onClick={save}>
              Send
            </Button>
          </div>
        </InputGroupAddon>
      </InputGroup>
    </div>
  )
}
