import type { ChatTools } from '@tamery/ai/tools'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { View } from 'react-native'
import { useSubscription } from 'seitu/react'

import { autoApprovalsStore } from '~/core/chat/auto-approval'
import { capture } from '~/core/chat/capture'
import { phoneDatabase } from '~/core/chat/database'
import { approvalMode } from '~/core/chat/stores'
import { GlassButton } from '~/ui/glass-button'
import { StatusPill } from '~/ui/status-pill'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { Statement, ToolCard } from './tool-card'

type ExecuteInput = ChatTools['execute']['input']

export const WriteApproval = ({
  decide,
  input,
  toolCallId,
}: {
  decide: (data: {
    approved: boolean
    input: ExecuteInput
    toolCallId: string
  }) => Promise<unknown>
  input: ExecuteInput
  toolCallId: string
}) => {
  const mode = useSubscription(approvalMode)
  const approval = useSubscription(autoApprovalsStore, {
    selector: (approvals) => approvals[toolCallId],
  })
  const { connectionName, kind } = phoneDatabase.describe(input)
  const isDesktopOnly = safeStorage.names(input.statement).length > 0
  const properties = { kind, mode }
  let note = 'Waits for your Run'
  if (isDesktopOnly) {
    note = 'Uses safe storage: this change runs only in the Tamery desktop app'
  } else if (approval === 'checking') {
    note = 'Auto is checking whether this is safe to run'
  } else if (approval === 'run') {
    note = 'Auto is running this change'
  }

  return (
    <ToolCard
      icon="pencil.and.list.clipboard"
      running={approval === 'checking' || approval === 'run'}
      title={connectionName ? `Change in ${connectionName}` : 'Change'}
    >
      <Statement text={input.statement} />
      <View
        style={{ alignItems: 'center', flexDirection: 'row', gap: space(2) }}
      >
        <StatusPill
          label={kind === 'destructive' ? 'Destructive' : 'Changes data'}
          tone={kind === 'destructive' ? 'warning' : 'primary'}
        />
        <Text size="xs" style={{ flex: 1 }} tone="mutedForeground">
          {note}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        <View style={{ flex: 1 }}>
          <GlassButton
            compact
            disabled={approval === 'run'}
            label="Decline"
            onPress={() => {
              capture('ai_chat_write_declined', properties)
              void decide({ approved: false, input, toolCallId })
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <GlassButton
            compact
            disabled={isDesktopOnly || approval === 'run'}
            label="Run"
            onPress={() => {
              capture('ai_chat_write_approved', properties)
              void decide({ approved: true, input, toolCallId })
            }}
            prominent
          />
        </View>
      </View>
    </ToolCard>
  )
}
