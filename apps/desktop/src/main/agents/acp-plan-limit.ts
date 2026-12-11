import { RequestError } from '@agentclientprotocol/sdk'
import { Option, Schema } from 'effect'

// WARN(contract): What the Claude Code and Codex adapters put in a refused turn's error; ACP has no code for a plan limit.
const readPlanLimit = Schema.decodeUnknownOption(
  Schema.Union([
    Schema.Struct({
      errorKind: Schema.Literal('rate_limit'),
      rateLimit: Schema.optional(
        Schema.Struct({ resetsAt: Schema.optional(Schema.Finite) })
      ),
    }),
    Schema.Struct({ codexErrorInfo: Schema.Literal('usageLimitExceeded') }),
  ])
)

export const getPlanLimit = (cause: unknown) => {
  const limit =
    cause instanceof RequestError
      ? Option.getOrNull(readPlanLimit(cause.data))
      : null
  if (!limit) {
    return null
  }
  const resetsAt =
    'rateLimit' in limit ? (limit.rateLimit?.resetsAt ?? null) : null
  return { kind: 'limited' as const, resetsAt: resetsAt && resetsAt * 1000 }
}
