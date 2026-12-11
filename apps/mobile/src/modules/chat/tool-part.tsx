import { isFolderTool } from '@tamery/ai/folder-tools'
import type { AppMessagePart } from '@tamery/ai/message'
import { SKIPPED } from '@tamery/ai/tools'
import { FOLDER_ELSEWHERE } from '@tamery/chat/claims'
import { getToolName, isToolUIPart } from 'ai'

import { Text } from '~/ui/text'

import { AskUser } from './ask-user'
import { ResultTable } from './result-table'
import { Statement, ToolCard } from './tool-card'
import type { useChatSession } from './use-chat-session'
import { WriteApproval } from './write-approval'

type Decide = ReturnType<typeof useChatSession>['decide']

const isRunning = (state: string) =>
  state === 'input-streaming' || state === 'input-available'

const humanName = (name: string) => name.replaceAll('_', ' ')

export const ToolPart = ({
  decide,
  isReady,
  part,
}: {
  decide: Decide
  isReady: boolean
  part: AppMessagePart
}) => {
  if (!isToolUIPart(part)) {
    return null
  }
  const failure =
    part.state === 'output-error' ? (
      <Text
        size="sm"
        tone={part.errorText === SKIPPED ? 'warning' : 'destructive'}
      >
        {part.errorText}
      </Text>
    ) : null

  switch (part.type) {
    case 'tool-query': {
      return (
        <ToolCard
          icon="tablecells"
          running={isRunning(part.state)}
          title="Query"
        >
          {part.input?.statement ? (
            <Statement text={part.input.statement} />
          ) : null}
          {part.state === 'output-available' ? (
            <ResultTable sets={part.output} />
          ) : null}
          {failure}
        </ToolCard>
      )
    }
    case 'tool-execute': {
      if (part.state === 'input-available') {
        return (
          <WriteApproval
            auto={decide.auto}
            decide={isReady ? decide.write : null}
            input={part.input}
            toolCallId={part.toolCallId}
          />
        )
      }
      return (
        <ToolCard
          icon="pencil.and.list.clipboard"
          running={part.state === 'input-streaming'}
          title="Change"
        >
          {part.input?.statement ? (
            <Statement text={part.input.statement} />
          ) : null}
          {part.state === 'output-available' ? (
            <ResultTable sets={part.output} />
          ) : null}
          {failure}
        </ToolCard>
      )
    }
    case 'tool-ask_user': {
      if (part.state === 'input-available') {
        return (
          <AskUser
            answer={decide.answer}
            questions={part.input.questions}
            toolCallId={part.toolCallId}
          />
        )
      }
      return (
        <ToolCard icon="questionmark.bubble" title="Question">
          {part.state === 'output-available'
            ? part.output.answers.map((answer, index) => (
                <Text key={index} size="sm" tone="mutedForeground">
                  {answer.question}: {answer.answer.join(', ')}
                </Text>
              ))
            : null}
          {failure}
        </ToolCard>
      )
    }
    default: {
      const isElsewhere =
        part.state === 'input-available' && isFolderTool(getToolName(part))
      return (
        <ToolCard
          icon="wrench.and.screwdriver"
          running={!isElsewhere && isRunning(part.state)}
          title={humanName(getToolName(part))}
        >
          {isElsewhere ? (
            <Text size="sm" tone="mutedForeground">
              {FOLDER_ELSEWHERE}
            </Text>
          ) : null}
          {failure}
        </ToolCard>
      )
    }
  }
}
