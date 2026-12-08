import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'

import { posthog } from '~/core/analytics/posthog'
import { authClient } from '~/core/auth/auth'
import { useChatModels } from '~/modules/chat/model/chat-models'

import { CompactAtField } from './compact-at-field'

export const ChatCompaction = () => {
  const { data: session } = authClient.useSession()
  const { data: models } = useChatModels()
  if (!session) {
    return null
  }

  return (
    <SettingsGroup title="Chats">
      <SettingsRow
        title="Compact at"
        description="Tokens at which a chat summarizes its earlier messages. Empty uses 80% of the model's window."
      >
        <CompactAtField
          className="w-56"
          max={models?.maxCompactAt}
          defaultValue={session.user.chatCompactAt ?? null}
          placeholder="Default"
          onCommit={async (next) => {
            const { error } = await authClient.updateUser({
              chatCompactAt: next,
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
    </SettingsGroup>
  )
}
