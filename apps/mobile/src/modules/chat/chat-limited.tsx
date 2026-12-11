import type { LimitWait } from '@tamery/chat/limit-waits'
import { router } from 'expo-router'
import { useEffect, useEffectEvent, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSubscription } from 'seitu/react'

import { capture } from '~/core/chat/capture'
import { acceptWait, skipProvider, stopWaiting } from '~/core/chat/limit-waits'
import { chatModel } from '~/core/chat/stores'
import { GlassButton } from '~/ui/glass-button'
import { Icon } from '~/ui/icon'
import { Text } from '~/ui/text'
import { radius, space, useTheme } from '~/ui/theme'

const formatTime = (time: number) => {
  const at = new Date(time)
  const clock = at.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })
  return at.toDateString() === new Date().toDateString()
    ? `at ${clock}`
    : `on ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${clock}`
}

export const ChatLimited = ({
  chatId,
  onGoOn,
  wait,
}: {
  chatId: string
  onGoOn: () => void
  wait: LimitWait
}) => {
  const { colors } = useTheme()
  const model = useSubscription(chatModel)
  const before = useRef(model)
  const switched = useEffectEvent(() => {
    capture('ai_chat_limit_switched')
    skipProvider(chatId, wait)
    onGoOn()
  })
  useEffect(() => {
    if (before.current !== model) {
      before.current = model
      switched()
    }
  }, [model])

  return (
    <View
      style={{
        backgroundColor: colors.background,
        borderColor: colors.border,
        borderRadius: radius['2xl'],
        borderWidth: StyleSheet.hairlineWidth,
        gap: space(3),
        padding: space(4),
      }}
    >
      <View
        style={{ alignItems: 'center', flexDirection: 'row', gap: space(2) }}
      >
        <Icon name="pause.circle" size={18} tone="warning" />
        <Text weight="semibold">
          {wait.isAccepted ? 'Waiting for the limit' : 'This chat hit a limit'}
        </Text>
      </View>
      <Text size="sm" tone="mutedForeground">
        {`The chat tries again ${formatTime(wait.resumeAt)} while Tamery is open.`}
      </Text>
      {wait.isAccepted ? null : (
        <GlassButton
          label="Wait until reset"
          onPress={() => {
            capture('ai_chat_limit_wait_accepted')
            acceptWait(chatId)
          }}
          prominent
        />
      )}
      <GlassButton
        label="Change model"
        onPress={() => {
          capture('ai_chat_model_picker_opened', { where: 'limit' })
          router.push('/chat/model')
        }}
      />
      <GlassButton
        label="Don’t wait"
        onPress={() => {
          capture('ai_chat_limit_wait_stopped')
          stopWaiting(chatId)
        }}
      />
    </View>
  )
}
