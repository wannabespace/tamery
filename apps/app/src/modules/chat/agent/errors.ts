import { Schema } from 'effect'

export class AgentUnanswered extends Schema.TaggedError<AgentUnanswered>()(
  'AgentUnanswered',
  { message: Schema.String }
) {}
