import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import { plural } from '@tamery/shared/utils'
import {
  useMessageScroller,
  useMessageScrollerScrollable,
  useMessageScrollerVisibility,
} from '@tamery/ui/components/message-scroller'
import {
  createPopoverHandle,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@tamery/ui/components/popover'
import { Response } from '@tamery/ui/components/response'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { cn } from '@tamery/ui/utils/cn'
import type { RefObject } from 'react'
import { useState } from 'react'

import { posthog } from '~/core/analytics/posthog'
import { ShortcutKbd } from '~/core/keyboard/shortcut-kbd'
import { useShortcuts } from '~/core/keyboard/use-shortcuts'

import { sqlRuns } from '../composer/sql-run'
import { MODEL_DISALLOWED_ELEMENTS } from './model-elements'

const PREVIEW_LENGTH = 300
// WARN(sync): Keep in sync with the rail's `h-2.5` slots and its `100%-6rem` cap.
const SLOT_HEIGHT = 10
const RAIL_MARGIN = 96

interface Turn {
  answer: string
  id: string
  messageIds: string[]
  question: string
}

const toTurns = (messages: AppUIMessage[]) => {
  const turns: Turn[] = []
  for (const message of messages) {
    const turn = turns.at(-1)
    if (message.role === 'user') {
      turns.push({
        answer: '',
        id: message.id,
        messageIds: [message.id],
        question:
          textFromMessage(message) ||
          sqlRuns(message)[0]?.statement ||
          plural(
            message.parts.filter(({ type }) => type === 'file').length,
            'file'
          ),
      })
    } else if (turn) {
      turn.messageIds.push(message.id)
      turn.answer ||= textFromMessage(message).slice(0, PREVIEW_LENGTH)
    }
  }
  return turns
}

export const TurnRail = ({
  messages,
  transcript,
}: {
  messages: AppUIMessage[]
  transcript: RefObject<HTMLElement | null>
}) => {
  const { scrollToMessage } = useMessageScroller()
  const { end, start } = useMessageScrollerScrollable()
  const { visibleMessageIds } = useMessageScrollerVisibility()
  // oxlint-disable-next-line react/hook-use-state -- a stable handle per mount, never set
  const [preview] = useState(createPopoverHandle<Turn>)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [room, setRoom] = useState(0)
  const turns = toTurns(messages)
  const isOnScreen = (turn: Turn) =>
    turn.messageIds.some((id) => visibleMessageIds.includes(id))
  const jumpTo = (turn: Turn | undefined, via: 'keyboard' | 'rail') => {
    if (turn) {
      posthog.capture('ai_chat_turn_jumped', { via })
      scrollToMessage(turn.id, { behavior: 'smooth' })
    }
  }
  const topmost = turns.findIndex(isOnScreen)
  useShortcuts(
    [
      {
        callback: () => jumpTo(turns[topmost - 1], 'keyboard'),
        shortcut: 'chatPreviousTurn',
      },
      {
        callback: () => jumpTo(turns[topmost + 1], 'keyboard'),
        shortcut: 'chatNextTurn',
      },
    ],
    { target: transcript }
  )
  const shortcuts = (
    <>
      <ShortcutKbd shortcut="chatPreviousTurn" />
      <ShortcutKbd shortcut="chatNextTurn" />
    </>
  )
  if (turns.length < 2 || !(start || end)) {
    return null
  }

  return (
    <div
      ref={(box) => {
        if (!box) {
          return
        }
        const observer = new ResizeObserver(() => setRoom(box.clientHeight))
        observer.observe(box)
        return () => observer.disconnect()
      }}
      className="@container pointer-events-none absolute inset-0"
    >
      <Tooltip open={isPreviewing ? false : undefined} shortcut={shortcuts}>
        <TooltipTrigger
          disabled
          render={
            <nav
              aria-label="Jump to message"
              className={cn(
                'pointer-events-auto absolute top-1/2 right-3 hidden max-h-[calc(100%-6rem)] -translate-y-1/2 flex-col overflow-hidden @3xl:flex',
                turns.length * SLOT_HEIGHT > room - RAIL_MARGIN && 'invisible'
              )}
            />
          }
        >
          {turns.map((turn, index) => (
            <PopoverTrigger
              key={turn.id}
              handle={preview}
              payload={turn}
              openOnHover
              delay={100}
              tabIndex={-1}
              aria-label={`Go to message ${index + 1}`}
              className="group/turn flex h-2.5 w-5 shrink-0 items-center justify-end"
              onClick={() => jumpTo(turn, 'rail')}
            >
              <span
                className={cn(
                  'bg-foreground/20 group-hover/turn:bg-foreground/50 ease-house h-0.5 w-2.5 rounded-full transition-[width,background-color] duration-150',
                  isOnScreen(turn) &&
                    'bg-foreground/70 group-hover/turn:bg-foreground w-3.5'
                )}
              />
            </PopoverTrigger>
          ))}
          <Popover handle={preview} onOpenChange={setIsPreviewing}>
            {({ payload }) => (
              <PopoverContent side="left" detached className="max-w-72">
                {payload && (
                  <div className="flex flex-col gap-2">
                    <div data-mask className="flex flex-col gap-2">
                      <p className="line-clamp-2 whitespace-pre-wrap">
                        {payload.question}
                      </p>
                      {payload.answer && (
                        <div className="text-muted-foreground line-clamp-3">
                          <Response
                            disallowedElements={MODEL_DISALLOWED_ELEMENTS}
                          >
                            {payload.answer}
                          </Response>
                        </div>
                      )}
                    </div>
                    <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
                      Jump to message
                      {shortcuts}
                    </div>
                  </div>
                )}
              </PopoverContent>
            )}
          </Popover>
        </TooltipTrigger>
        <TooltipContent side="top" />
      </Tooltip>
    </div>
  )
}
