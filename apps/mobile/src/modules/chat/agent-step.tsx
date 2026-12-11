import { useMutation } from '@tanstack/react-query'
import type { DynamicToolUIPart } from 'ai'
import { Effect } from 'effect'
import { View } from 'react-native'

import { ApiClient } from '~/core/api/api'
import { capture } from '~/core/chat/capture'
import { runtime } from '~/core/runtime'
import { GlassButton } from '~/ui/glass-button'
import { Text } from '~/ui/text'
import { space } from '~/ui/theme'

import { Statement, ToolCard } from './tool-card'

const getField = (input: unknown, key: string) => {
  const value =
    input && typeof input === 'object'
      ? Object.entries(input).find(([name]) => name === key)?.[1]
      : null
  return typeof value === 'string' ? value : null
}

/** WARN(security): Parts come from the agent the user ran on their computer; read their fields defensively. */
export const AgentStep = ({ part }: { part: DynamicToolUIPart }) => {
  const kind = getField(part.input, 'kind') ?? 'other'
  const details = getField(part.input, 'details')
  const askId = part.state === 'approval-requested' ? part.approval.id : null
  const { isPending, isSuccess, mutate } = useMutation({
    mutationFn: (data: { approved: boolean; id: string }) =>
      runtime.runPromise(
        Effect.andThen(ApiClient, (api) => api.AnswerAgentAsk(data))
      ),
    onMutate: ({ approved }) =>
      capture('acp_permission_answered', { approved, kind }),
  })

  return (
    <ToolCard
      icon="terminal"
      running={part.state === 'input-available'}
      title={getField(part.input, 'title') ?? 'Tool call'}
    >
      {details ? <Statement text={details} /> : null}
      {part.state === 'output-error' ? (
        <Text size="sm" tone="destructive">
          {part.errorText}
        </Text>
      ) : null}
      {part.state === 'output-denied' ? (
        <Text size="sm" tone="mutedForeground">
          Declined
        </Text>
      ) : null}
      {askId ? (
        <View style={{ flexDirection: 'row', gap: space(2) }}>
          <View style={{ flex: 1 }}>
            <GlassButton
              compact
              disabled={isPending || isSuccess}
              label="Decline"
              onPress={() => mutate({ approved: false, id: askId })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <GlassButton
              compact
              disabled={isPending || isSuccess}
              label="Allow"
              onPress={() => mutate({ approved: true, id: askId })}
              prominent
            />
          </View>
        </View>
      ) : null}
    </ToolCard>
  )
}
