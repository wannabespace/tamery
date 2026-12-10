import { ChatLimited } from '../limits/chat-limited'
import type { ChatSession } from '../session/use-chat-session'
import { ChatError } from './chat-error'
import { ChatPaused } from './chat-paused'

type CompactFrom = 'command' | 'meter'

export const ChatNotices = ({
  compact,
  session,
}: {
  compact: {
    error: Error | null
    mutate: (from: CompactFrom) => void
    reset: () => void
    variables: CompactFrom | undefined
  }
  session: ChatSession
}) => (
  <>
    {session.limitWait && (
      <ChatLimited
        chatId={session.chatId}
        wait={session.limitWait}
        onGoOn={() => session.retry(true)}
      />
    )}
    {session.error && !session.limitWait && (
      <ChatError
        chatId={session.chatId}
        error={session.error}
        onClear={() => session.clearError()}
        onRetry={() => session.retry()}
      />
    )}
    {compact.error && (
      <ChatError
        chatId={session.chatId}
        error={compact.error}
        onClear={() => compact.reset()}
        onRetry={() => compact.mutate(compact.variables ?? 'command')}
      />
    )}
    {session.pausedBy && !session.limitWait && (
      <ChatPaused by={session.pausedBy} onContinue={() => session.resume()} />
    )}
  </>
)
