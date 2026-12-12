import type { DynamicToolUIPart } from 'ai'

import { Text } from '~/ui/text'

import { Statement, ToolCard } from './tool-card'

const getField = (input: unknown, key: string) => {
  const value =
    input && typeof input === 'object'
      ? Object.entries(input).find(([name]) => name === key)?.[1]
      : null
  return typeof value === 'string' ? value : null
}

/** WARN(security): Read-only: an agent's asks are answered only on the computer running it. */
export const AgentStep = ({ part }: { part: DynamicToolUIPart }) => {
  const details = getField(part.input, 'details')

  return (
    <ToolCard
      icon="terminal"
      running={part.state === 'input-available'}
      title={getField(part.input, 'title') ?? 'Tool call'}
    >
      {details ? <Statement text={details} /> : null}
      {part.state === 'approval-requested' ? (
        <Text size="sm" tone="mutedForeground">
          Waiting for an answer on the computer running it
        </Text>
      ) : null}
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
    </ToolCard>
  )
}
