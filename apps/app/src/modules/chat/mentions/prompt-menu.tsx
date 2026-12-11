import { objectEntries } from '@tamery/shared/utils'
import { Button } from '@tamery/ui/components/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from '@tamery/ui/components/command'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef } from 'react'

import type { PromptSuggestion, usePromptMentions } from './prompt-mentions'
import { SuggestionContent } from './prompt-suggestion'

const GROUPS = {
  chat: 'Chats',
  command: 'Commands',
  connection: 'Connections',
  skill: 'Your skills',
  table: 'Tables',
} satisfies Record<PromptSuggestion['kind'], string>

export const PromptMenu = ({
  menu,
}: {
  menu: ReturnType<typeof usePromptMentions>
}) => {
  const listRef = useRef<HTMLDivElement>(null)
  const expandedHeading = (
    <span className="flex items-center gap-1.5">
      <span data-mask>{menu.expanded}</span>
      <Button variant="ghost-muted" size="xs" onClick={() => menu.collapse()}>
        ← Back
      </Button>
    </span>
  )

  // WARN(engine): Arrows reach the menu through the textarea, never cmdk's own keys, so cmdk never scrolls the selection into view.
  useEffect(() => {
    const item = listRef.current?.querySelector(
      `[cmdk-item][data-value="${CSS.escape(menu.highlighted)}"]`
    )
    item?.scrollIntoView({ block: 'nearest' })
    // WARN(engine): cmdk sets its own item ids, so the combobox reads the active one from the DOM.
    const textarea = menu.textareaRef.current
    if (menu.isOpen && item) {
      textarea?.setAttribute('aria-activedescendant', item.id)
    } else {
      textarea?.removeAttribute('aria-activedescendant')
    }
  }, [menu.highlighted, menu.isOpen, menu.textareaRef])

  return (
    <AnimatePresence>
      {menu.isOpen && (
        <motion.div
          key="prompt-menu"
          id={menu.listId}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8, transition: { duration: 0.1 } }}
          transition={{ duration: 0.15, ease: [0.32, 0.72, 0, 1] }}
          className="bg-popover ring-foreground/4 absolute inset-x-2 bottom-full z-30 overflow-hidden rounded-xl shadow-xl ring"
          onMouseDown={(event) => event.preventDefault()}
        >
          <Command
            shouldFilter={false}
            size="sm"
            value={menu.highlighted}
            onValueChange={(value) => menu.setHighlighted(value)}
          >
            <CommandList ref={listRef} aria-label="Suggestions">
              {menu.expanded && menu.suggestions.length === 0 && (
                <CommandGroup heading={expandedHeading}>
                  <CommandEmpty>No matching databases</CommandEmpty>
                </CommandGroup>
              )}
              {objectEntries(
                Object.groupBy(menu.suggestions, ({ kind }) => kind)
              ).map(([kind, items]) => (
                <CommandGroup
                  key={kind}
                  heading={
                    menu.expanded && kind === 'connection'
                      ? expandedHeading
                      : GROUPS[kind]
                  }
                >
                  {items?.map((suggestion) => (
                    <CommandItem
                      key={suggestion.id}
                      value={suggestion.id}
                      onSelect={() => menu.pick(suggestion)}
                    >
                      <SuggestionContent
                        suggestion={suggestion}
                        onExpand={() => menu.expand(suggestion)}
                      />
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
