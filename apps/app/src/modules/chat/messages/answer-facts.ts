import type { AppMessageMetadata } from '@tamery/ai/message'
import { format } from 'date-fns'

import { formatTokens } from '~/utils/tokens'

import { EFFORT_LABELS } from '../model/model-options'

export const getAnswerFacts = ({ agent, ...answer }: AppMessageMetadata) => {
  const { context, contextWindow, effort, tokens } = {
    ...answer,
    effort: answer.model && answer.effort && EFFORT_LABELS[answer.effort],
    ...agent,
  }
  return [
    { label: 'Model', value: agent?.model },
    { label: 'Effort', value: effort },
    { label: 'Tokens', value: tokens && tokens.toLocaleString('en-US') },
    {
      label: 'Context',
      value:
        context &&
        contextWindow &&
        `${formatTokens(context)} of ${formatTokens(contextWindow)}`,
    },
    {
      label: 'Started',
      value: answer.startedAt && format(answer.startedAt, 'MMM d, yyyy, HH:mm'),
    },
  ].flatMap(({ label, value }) => (value ? [{ label, value }] : []))
}
