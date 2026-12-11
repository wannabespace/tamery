import { View } from 'react-native'

import { GlassButton } from '~/ui/glass-button'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { ChatLimited } from './chat-limited'
import type { useChatSession } from './use-chat-session'

export const ChatNotice = ({
  chatId,
  session: { clearError, error, limitWait, retry },
}: {
  chatId: string
  session: Pick<
    ReturnType<typeof useChatSession>,
    'clearError' | 'error' | 'limitWait' | 'retry'
  >
}) => {
  if (limitWait) {
    return (
      <ChatLimited chatId={chatId} onGoOn={() => retry()} wait={limitWait} />
    )
  }
  return error ? (
    <View style={{ gap: space(2) }}>
      <Text size="sm" tone="destructive">
        Tamery couldn’t get an answer. Try again in a moment.
      </Text>
      <GlassButton
        label="Try again"
        onPress={() => {
          clearError()
          retry()
        }}
      />
    </View>
  ) : null
}
