import type { ChatBlock } from '@tamery/chat/access'
import * as WebBrowser from 'expo-web-browser'
import { useEffect } from 'react'
import { AppState, StyleSheet, View } from 'react-native'

import { capture } from '~/core/chat/capture'
import { refreshAi } from '~/core/chat/queries'
import { env } from '~/core/env'
import { GlassButton } from '~/ui/glass-button'
import { Icon } from '~/ui/icon'
import { Text } from '~/ui/text'
import { radius, space, useTheme } from '~/ui/theme'

const BLOCKS = {
  'needs-plan': {
    buy: 'Upgrade to Pro',
    description:
      'Subscribe to Pro to chat with Tamery’s AI, or add your own AI provider: an API key or an OpenAI-compatible endpoint.',
    title: 'Choose how the chat answers',
  },
  off: {
    buy: 'Open AI settings',
    description:
      'None of your AI providers is on. Turn Tamery credits back on in Settings → AI, or add your own provider.',
    title: 'No AI provider can answer',
  },
  offline: {
    buy: 'Open AI settings',
    description:
      'Your coding agent runs in the Tamery desktop app on the computer you added it on. Chat with it in Tamery on the web or on a computer connected to that one, or turn on another provider to chat here.',
    title: 'Your agent isn’t reachable here',
  },
  spent: {
    buy: 'Add credits',
    description:
      'You’ve used this month’s included AI budget and your credits. Add credits, or add your own AI provider to keep going.',
    title: 'This month’s AI budget is used',
  },
} as const

export const ChatBlocked = ({ block }: { block: ChatBlock }) => {
  const copy = BLOCKS[block]
  const { colors } = useTheme()

  useEffect(() => {
    capture('ai_chat_blocked_shown', { block, where: 'composer' })
  }, [block])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshAi()
      }
    })
    return () => subscription.remove()
  }, [])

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
        <Icon name="exclamationmark.triangle" size={18} tone="warning" />
        <Text weight="semibold">{copy.title}</Text>
      </View>
      <Text size="sm" tone="mutedForeground">
        {copy.description}
      </Text>
      <GlassButton
        label={copy.buy}
        onPress={() => {
          capture('ai_chat_blocked_buy_clicked', { block })
          void WebBrowser.openBrowserAsync(env.MAIN_URL)
        }}
        prominent
      />
    </View>
  )
}
