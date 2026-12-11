import type { FailedProvider } from '@tamery/ai/message'
import { failureReason } from '@tamery/ai/message'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import { Predicate, Schema } from 'effect'

export class AgentUnanswered extends Schema.TaggedError<AgentUnanswered>()(
  'AgentUnanswered',
  { message: Schema.String }
) {}

export class AgentLimited extends Schema.TaggedError<AgentLimited>()(
  'AgentLimited',
  {
    agentId: Schema.String,
    message: Schema.String,
    providerId: Schema.String,
    resetsAt: Schema.NullOr(Schema.Finite),
  }
) {}

const getReasons = (failed: readonly FailedProvider[]) =>
  failed.map((agent) => `${agent.name} ${failureReason(agent)}`).join(', ')

// WARN(contract): With nothing left to pay for the turn, the server refuses it before it reads which agents failed.
export const withFailedAgents =
  (failed: readonly FailedProvider[]) => (error: unknown) => {
    if (Predicate.isTagged(error, 'NoAiProvider')) {
      const { message } = new NoAiProvider()
      return new NoAiProvider({ message: `${getReasons(failed)}. ${message}` })
    }
    if (Predicate.isTagged(error, 'AiBudgetSpent')) {
      const { message } = new AiBudgetSpent()
      return new AiBudgetSpent({ message: `${getReasons(failed)}. ${message}` })
    }
    return error
  }
