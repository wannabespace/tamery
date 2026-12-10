import type { ChatTools } from '@tamery/ai/tools'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { View } from 'react-native'
import { useSubscription } from 'seitu/react'

import { autoApprovalsStore } from '~/core/chat/auto-approval'
import { capture } from '~/core/chat/capture'
import { phoneDatabase } from '~/core/chat/database'
import { approvalMode } from '~/core/chat/stores'
import { decidedElsewhereStore } from '~/core/chat/tool-call-claim'
import { runtime } from '~/core/runtime'
import { GlassButton } from '~/ui/glass-button'
import { StatusPill } from '~/ui/status-pill'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { Statement, ToolCard } from './tool-card'

type ExecuteInput = ChatTools['execute']['input']

interface Decision {
  approved: boolean
  input: ExecuteInput
  toolCallId: string
}

export const WriteApproval = ({
  auto,
  decide,
  input,
  toolCallId,
}: {
  auto: (data: Omit<Decision, 'approved'>) => Promise<unknown>
  decide: ((data: Decision) => Promise<unknown>) | null
  input: ExecuteInput
  toolCallId: string
}) => {
  const isAuto = useSubscription(approvalMode) === 'auto'
  const { isPending, mutate, variables } = useMutation({
    mutationFn: (data: Decision) => decide?.(data) ?? Promise.resolve(),
  })
  const { data: write } = useQuery({
    queryFn: () => runtime.runPromise(phoneDatabase.prepareWrite(input)),
    queryKey: ['agent-write-prepare', toolCallId],
    retry: false,
    staleTime: Infinity,
  })
  const approval = useSubscription(autoApprovalsStore, {
    selector: (approvals) => approvals[toolCallId],
  })
  const isDecidedElsewhere = useSubscription(decidedElsewhereStore, {
    selector: (calls) => calls[toolCallId] === true,
  })
  const isDesktopOnly = safeStorage.names(input.statement).length > 0
  const destructive = write?.kind === 'destructive'
  const properties = {
    destructive,
    dialect: write ? getDialect(write.connection.type) : null,
  }

  useEffect(() => {
    if (isAuto && decide) {
      void auto({ input, toolCallId })
    }
  }, [auto, decide, input, isAuto, toolCallId])

  let note = 'Waits for your Run'
  if (isDecidedElsewhere) {
    note = 'Decided on another device'
  } else if (isDesktopOnly) {
    note = 'Uses safe storage: this change runs only in the Tamery desktop app'
  } else if (approval === 'checking') {
    note = 'Auto is checking whether this is safe to run'
  } else if (approval === 'run') {
    note = 'Auto is running this change'
  }
  const isLocked =
    !decide || isDecidedElsewhere || approval === 'run' || isPending

  return (
    <ToolCard
      icon="pencil.and.list.clipboard"
      running={approval === 'checking' || approval === 'run'}
      title={write ? `Change in ${write.connection.name}` : 'Change'}
    >
      <Statement text={input.statement} />
      <View
        style={{ alignItems: 'center', flexDirection: 'row', gap: space(2) }}
      >
        <StatusPill
          label={destructive ? 'Destructive' : 'Changes data'}
          tone={destructive ? 'warning' : 'primary'}
        />
        <Text size="xs" style={{ flex: 1 }} tone="mutedForeground">
          {note}
        </Text>
      </View>
      {isDecidedElsewhere ? null : (
        <View style={{ flexDirection: 'row', gap: space(2) }}>
          <View style={{ flex: 1 }}>
            <GlassButton
              compact
              disabled={isLocked}
              label="Decline"
              loading={isPending && !variables.approved}
              onPress={() => {
                capture('ai_chat_write_declined', properties)
                mutate({ approved: false, input, toolCallId })
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <GlassButton
              compact
              disabled={isDesktopOnly || isLocked}
              label="Run"
              loading={isPending && variables.approved}
              onPress={() => {
                capture('ai_chat_write_approved', properties)
                mutate({ approved: true, input, toolCallId })
              }}
              prominent
            />
          </View>
        </View>
      )}
    </ToolCard>
  )
}
