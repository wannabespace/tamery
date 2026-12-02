import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { toast } from 'sonner'

import { authClient } from '~/lib/auth'
import { posthog } from '~/lib/posthog'
import { useChatModels } from '~/modules/chat/model/chat-models'

import { CompactAtField } from './compact-at-field'

export const ChatCompaction = () => {
  const { data: session } = authClient.useSession()
  const { data: models } = useChatModels()
  if (!session) {
    return null
  }
  const current = session.user.chatCompactAt ?? null

  return (
    <SettingsGroup title="Chats">
      <SettingsRow
        title="Compact at"
        description="Tokens a chat reaches before its earlier messages are summarized, from 50,000 up to 80% of the model's window. Type 60k or 1m. Empty uses 80% of the model's window."
      >
        <CompactAtField
          className="w-56"
          max={models?.maxCompactAt}
          defaultValue={current}
          placeholder="Default"
          onCommit={async (next) => {
            if (next === current) {
              return
            }
            posthog.capture('ai_compact_at_default_set', {
              custom: next !== null,
            })
            const { error } = await authClient.updateUser({
              chatCompactAt: next,
            })
            if (error) {
              toast.error(error.message)
            }
          }}
        />
      </SettingsRow>
    </SettingsGroup>
  )
}
