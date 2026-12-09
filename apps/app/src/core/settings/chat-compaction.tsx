import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'

import { posthog } from '~/core/analytics/posthog'
import { authClient } from '~/core/auth/auth'

import { CompactAtField } from './compact-at-field'

export const ChatCompaction = () => {
  const { data: session } = authClient.useSession()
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
    </SettingsGroup>
  )
}
