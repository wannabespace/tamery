import {
  Delete02Icon,
  PencilEdit01Icon,
  PinIcon,
  PinOffIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { HighlightText } from '@tamery/ui/components/custom/highlight'
import {
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@tamery/ui/components/sidebar'
import { Spinner } from '@tamery/ui/components/spinner'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { cn } from '@tamery/ui/utils/cn'
import { useSubscription } from 'seitu/react'

import { AppContextMenu, AppMenuButton } from '~/components/app-context-menu'
import type { AppMenuNode } from '~/components/app-menu'
import { useConnectionContext } from '~/core/connection/route'

import { useLiveStatus } from '../chat-links/use-live-status'
import { limitWaitsValue } from '../limits/waits'
import { openChat } from '../open-chat'
import { getChatInstance } from '../session/chat-client'
import { chatActions } from './chat-actions'

export type ChatStatus = 'failed' | 'limited' | 'unread' | 'waiting' | 'working'

const STATUS_DOT: Record<Exclude<ChatStatus, 'working'>, string> = {
  failed: 'bg-destructive',
  limited: 'bg-warning',
  unread: 'bg-primary',
  waiting: 'bg-warning',
}

const STATUS_LABEL: Record<ChatStatus, string> = {
  failed: 'Failed',
  limited: 'Waiting for a limit to reset',
  unread: 'New answer',
  waiting: 'Waiting for you',
  working: 'Working',
}

export interface ChatRow {
  date: Date
  id: string
  isDraft: boolean
  isPinned: boolean
  status?: ChatStatus
  title: string
}

const useRowStatus = (chatId: string, connectionResourceId: string) => {
  const status = useLiveStatus(
    getChatInstance({ chatId, connectionResourceId })
  )
  const isLimited = useSubscription(limitWaitsValue, {
    selector: (waits) => !!waits[chatId],
  })
  if (status === 'submitted' || status === 'streaming') {
    return 'working'
  }
  if (isLimited) {
    return 'limited'
  }
  return status === 'error' ? 'failed' : undefined
}

export const ChatListRow = ({
  controlId,
  isActive,
  isHighlighted,
  onDelete,
  onRename,
  row,
  search,
  snippet,
}: {
  controlId?: string
  isActive: boolean
  isHighlighted: boolean
  onDelete: () => void
  onRename: () => void
  row: ChatRow
  search: string
  snippet: string | null
}) => {
  const { connectionResource } = useConnectionContext()
  const status = useRowStatus(row.id, connectionResource.id) ?? row.status

  const items: AppMenuNode[] = [
    ...(row.isDraft
      ? []
      : [
          {
            icon: PencilEdit01Icon,
            label: 'Rename',
            onSelect: onRename,
          },
          {
            icon: row.isPinned ? PinOffIcon : PinIcon,
            label: row.isPinned ? 'Unpin' : 'Pin',
            onSelect: () => chatActions.togglePin(row.id, !row.isPinned),
          },
          { type: 'separator' as const },
        ]),
    {
      icon: Delete02Icon,
      label: row.isDraft ? 'Delete Draft' : 'Delete',
      onSelect: onDelete,
      variant: 'destructive',
    },
  ]

  return (
    <SidebarMenuItem data-highlighted={isHighlighted || undefined}>
      <AppContextMenu
        items={items}
        className="block"
        contentProps={{ className: 'min-w-48' }}
      >
        <SidebarMenuButton
          id={controlId}
          tabIndex={-1}
          isActive={isActive}
          onClick={() => openChat(connectionResource.id, row.id)}
        >
          <span className="truncate">
            <HighlightText text={row.title} match={search} />
          </span>
          {snippet && (
            <span className="text-muted-foreground min-w-0 flex-1 truncate">
              <HighlightText text={snippet} match={search} />
            </span>
          )}
          {row.isDraft && (
            <span className="text-muted-foreground ml-auto shrink-0 text-xs group-hover/menu-item:invisible">
              Draft
            </span>
          )}
          {status && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <span className="ml-auto flex size-4 shrink-0 items-center justify-center group-hover/menu-item:invisible" />
                }
              >
                <span className="sr-only">{STATUS_LABEL[status]}</span>
                {status === 'working' ? (
                  <Spinner className="text-muted-foreground size-3" />
                ) : (
                  <span
                    className={cn('size-1.5 rounded-full', STATUS_DOT[status])}
                  />
                )}
              </TooltipTrigger>
              <TooltipContent side="right">
                {STATUS_LABEL[status]}
              </TooltipContent>
            </Tooltip>
          )}
        </SidebarMenuButton>
        {row.isDraft ? (
          <SidebarMenuAction
            showOnHover
            tabIndex={-1}
            aria-label="Delete draft"
            className="top-1/2 -translate-y-1/2"
            onClick={onDelete}
          >
            <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
          </SidebarMenuAction>
        ) : (
          <AppMenuButton
            variant="muted"
            items={items}
            contentProps={{ className: 'min-w-48' }}
            render={
              <SidebarMenuAction
                showOnHover
                tabIndex={-1}
                aria-label="Chat actions"
                className="top-1/2 -translate-y-1/2"
              />
            }
          />
        )}
      </AppContextMenu>
    </SidebarMenuItem>
  )
}
