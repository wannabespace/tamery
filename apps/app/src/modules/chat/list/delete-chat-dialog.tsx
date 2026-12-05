import { RemoveDialog } from '@tamery/ui/components/custom/remove-dialog'

import { chatActions } from './chat-actions'

export const DeleteChatDialog = ({
  chat,
  onClose,
  resourceId,
}: {
  chat: { id: string; isDraft: boolean; title: string } | null
  onClose: () => void
  resourceId: string
}) => (
  <RemoveDialog
    open={!!chat}
    action="Delete"
    title={chat?.isDraft ? 'Delete Draft' : 'Delete Chat'}
    description={
      <>
        Delete{' '}
        <span data-mask className="font-semibold">
          {chat?.title}
        </span>
        ? This can’t be undone.
      </>
    }
    onClose={onClose}
    onRemove={() => chat && chatActions.remove(resourceId, chat.id)}
  />
)
