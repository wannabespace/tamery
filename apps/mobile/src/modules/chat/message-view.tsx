import type { AppUIMessage } from '@tamery/ai/message'
import { isToolUIPart } from 'ai'
import { View } from 'react-native'

import { Pinwheel } from '~/ui/logo'
import { Text } from '~/ui/text'
import { radius, space, useTheme } from '~/ui/theme'

import { Markdown } from './markdown'
import { ToolPart } from './tool-part'
import type { useChatSession } from './use-chat-session'

export const MessageView = ({
  decide,
  isLast,
  isReady,
  isWorking,
  message,
}: {
  decide: ReturnType<typeof useChatSession>['decide']
  isLast: boolean
  isReady: boolean
  isWorking: boolean
  message: AppUIMessage
}) => {
  const { colors } = useTheme()

  if (message.role === 'user') {
    const text = message.parts.flatMap((part) =>
      part.type === 'text' ? [part.text] : []
    )
    return (
      <View
        style={{
          alignSelf: 'flex-end',
          backgroundColor: colors.accent,
          borderRadius: radius['3xl'],
          maxWidth: '85%',
          paddingHorizontal: space(4),
          paddingVertical: space(2.5),
        }}
      >
        <Text selectable>{text.join('\n')}</Text>
      </View>
    )
  }

  const parts = message.parts.filter(
    (part) => (part.type === 'text' && part.text) || isToolUIPart(part)
  )

  return (
    <View style={{ gap: space(3) }}>
      {parts.map((part, index) =>
        part.type === 'text' ? (
          <Markdown key={index} text={part.text} />
        ) : (
          <ToolPart decide={decide} isReady={isReady} key={index} part={part} />
        )
      )}
      {isLast && isWorking && parts.length === 0 ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <Pinwheel size={20} />
        </View>
      ) : null}
    </View>
  )
}
