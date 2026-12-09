import { withMessage } from '@tamery/shared/errors/http'
import { Schema } from 'effect'

export class StatementRefused extends Schema.TaggedError<StatementRefused>()(
  'StatementRefused',
  { message: Schema.String }
) {}

export class StatementDeclined extends Schema.TaggedError<StatementDeclined>()(
  'StatementDeclined',
  withMessage('The user declined to run this statement.')
) {}

export class ApprovalAbandoned extends Schema.TaggedError<ApprovalAbandoned>()(
  'ApprovalAbandoned',
  withMessage('The agent stopped waiting.')
) {}

export class ToolCallRefused extends Schema.TaggedError<ToolCallRefused>()(
  'ToolCallRefused',
  { message: Schema.String }
) {}

export class SubagentStopped extends Schema.TaggedError<SubagentStopped>()(
  'SubagentStopped',
  withMessage('The subagent stopped before it reported.')
) {}

export class StoppedByUser extends Schema.TaggedError<StoppedByUser>()(
  'StoppedByUser',
  withMessage('Stopped by the user.')
) {}
