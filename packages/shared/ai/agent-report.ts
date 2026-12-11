import { Schema } from 'effect'

export const AGENT_REPORT_TEXT = 100

const Text = Schema.String.check(Schema.isMaxLength(AGENT_REPORT_TEXT))

/** WARN(security): An agent's own word on its answer: shown to the user, never read by compaction, limits or billing. */
export const agentReport = Schema.Struct({
  context: Schema.optional(Schema.Finite),
  contextWindow: Schema.optional(Schema.Finite),
  effort: Schema.optional(Text),
  model: Schema.optional(Text),
  tokens: Schema.optional(Schema.Finite),
})

export type AgentReport = typeof agentReport.Type
