import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@tamery/ui/components/drawer'
import { Suspense, useState } from 'react'

import { useConnectionContext } from '~/core/connection/route'

import { ChatConversation } from '../conversation/chat-conversation'
import { useChatSession } from '../session/use-chat-session'
import { ACTIVE, STATUS } from './subagent-status'
import type { Subagent } from './subagents-store'

const SubagentChat = ({
  canReply,
  chatId,
  isActive,
  onClose,
}: {
  canReply: boolean
  chatId: string
  isActive: boolean
  onClose: () => void
}) => {
  const { connectionResource } = useConnectionContext()
  const session = useChatSession({
    chatId,
    connectionResourceId: connectionResource.id,
  })
  return (
    <ChatConversation
      canInterrupt={false}
      canReply={canReply}
      isActive={isActive}
      onNewChat={onClose}
      session={session}
    />
  )
}

export const SubagentDrawer = ({
  agent,
  onClose,
  parentTitle,
}: {
  agent: Subagent | undefined
  onClose: () => void
  parentTitle: string
}) => {
  const [shown, setShown] = useState<{
    agent: Subagent
    opener: Element | null
  }>()
  if (agent && agent.chatId !== shown?.agent.chatId) {
    setShown({ agent, opener: document.activeElement })
  }
  const current = agent ?? shown?.agent

  return (
    <Drawer
      open={!!agent}
      onOpenChange={(open) => !open && onClose()}
      onOpenChangeComplete={(open) => {
        if (!open) {
          if (shown?.opener instanceof HTMLElement) {
            shown.opener.focus()
          }
          setShown(undefined)
        }
      }}
      swipeDirection="right"
      size="sm"
    >
      {current && (
        <DrawerContent className="sm:[--drawer-content-width:42rem]!">
          <DrawerHeader showCloseButton>
            <DrawerTitle data-mask>{current.title}</DrawerTitle>
            <div className="flex items-center gap-1.5 text-xs">
              <DrawerDescription data-mask className="truncate">
                Subagent of {parentTitle}
              </DrawerDescription>
              {STATUS[current.status]}
            </div>
          </DrawerHeader>
          <Suspense fallback={null}>
            <SubagentChat
              canReply={ACTIVE.some(([status]) => status === current.status)}
              chatId={current.chatId}
              isActive={!!agent}
              onClose={onClose}
            />
          </Suspense>
        </DrawerContent>
      )}
    </Drawer>
  )
}
