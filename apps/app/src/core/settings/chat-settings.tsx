import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { authClient } from '~/core/auth/auth'
import { chatSoundsValue } from '~/modules/chat/sounds/sounds'

import { CompactAtField } from './compact-at-field'

export const ChatSettings = () => {
  const { data: session } = authClient.useSession()
  const isSoundOn = useSubscription(chatSoundsValue)
  if (!session) {
    return null
  }

  return (
    <SettingsGroup title="Chats">
      <SettingsRow
        title="Compact at"
        description="Share of the model's window at which a chat summarizes its earlier messages, from 10% to 80%. Empty uses 80%."
      >
        <CompactAtField
          className="w-28"
          defaultValue={session.user.chatCompactPercent ?? null}
          placeholder="Default"
          onCommit={async (next) => {
            const { error } = await authClient.updateUser({
              chatCompactPercent: next,
            })
            posthog.capture('ai_compact_at_default_set', {
              custom: next !== null,
              success: !error,
            })
            if (error) {
              throw new Error(error.message)
            }
          }}
        />
      </SettingsRow>
      <SettingsRow
        htmlFor="chat-sounds"
        title="Sounds"
        description="While Tamery is in the background, plays a sound when an answer is ready, fails, or waits for your reply, Run or Allow."
      >
        <Switch
          id="chat-sounds"
          size="sm"
          checked={isSoundOn}
          onCheckedChange={(enabled) => {
            chatSoundsValue.set(enabled)
            posthog.capture('ai_chat_sounds_toggled', { enabled })
          }}
        />
      </SettingsRow>
    </SettingsGroup>
  )
}
