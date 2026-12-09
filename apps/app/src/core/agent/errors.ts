import { withMessage } from '@tamery/shared/errors/http'
import { Schema } from 'effect'

export const DECLINED = 'The user declined to run this statement.'
export const STOPPED = 'Stopped by the user.'

export class ToolCallRefused extends Schema.TaggedError<ToolCallRefused>()(
  'ToolCallRefused',
  { message: Schema.String }
) {}

export class StatementDeclined extends Schema.TaggedError<StatementDeclined>()(
  'StatementDeclined',
  withMessage(DECLINED)
) {}

export class ApprovalAbandoned extends Schema.TaggedError<ApprovalAbandoned>()(
  'ApprovalAbandoned',
  withMessage('The agent stopped waiting.')
) {}

export class SubagentStopped extends Schema.TaggedError<SubagentStopped>()(
  'SubagentStopped',
  withMessage('The subagent stopped before it reported.')
) {}

export class StoppedByUser extends Schema.TaggedError<StoppedByUser>()(
  'StoppedByUser',
  withMessage(STOPPED)
) {}
