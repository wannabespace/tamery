import type {
  SessionConfigOption,
  SessionUpdate,
  UsageUpdate,
} from '@agentclientprotocol/sdk'
import type { AgentReport } from '@tamery/shared/ai/agent-report'
import { AGENT_REPORT_TEXT } from '@tamery/shared/ai/agent-report'
import { Option, Schema } from 'effect'

// WARN(contract): A prompt's `usage` is still unstable in ACP, so the SDK's types leave it out.
const readUsage = Schema.decodeUnknownOption(
  Schema.Struct({
    usage: Schema.Struct({
      cachedReadTokens: Schema.optional(Schema.NullOr(Schema.Finite)),
      totalTokens: Schema.Finite,
    }),
  })
)

const getChoice = (options: SessionConfigOption[], category: string) => {
  const option = options.find((item) => item.category === category)
  return option?.type === 'select'
    ? ([...option.options]
        .flatMap((item) => ('options' in item ? item.options : item))
        .find(({ value }) => value === option.currentValue) ?? null)
    : null
}

const getEffort = (options: SessionConfigOption[]) => {
  const choice = getChoice(options, 'thought_level')
  return choice?.value === 'default' ? undefined : choice?.name
}

// WARN(contract): Claude Code's `default` model is named "Default"; its description says which model that is.
const getModel = (options: SessionConfigOption[]) => {
  const choice = getChoice(options, 'model')
  return (choice?.value === 'default' && choice.description) || choice?.name
}

export const createAgentReport = (
  initial: SessionConfigOption[] | null | undefined
) => {
  let options = initial ?? []
  let usage: UsageUpdate | null = null
  return {
    finish: (response: unknown): AgentReport => {
      const spent = Option.getOrNull(readUsage(response))?.usage
      return {
        context: usage?.used,
        contextWindow: usage?.size,
        effort: getEffort(options)?.slice(0, AGENT_REPORT_TEXT),
        model: getModel(options)?.slice(0, AGENT_REPORT_TEXT),
        tokens: spent && spent.totalTokens - (spent.cachedReadTokens ?? 0),
      }
    },
    read: (update: SessionUpdate) => {
      if (update.sessionUpdate === 'config_option_update') {
        options = update.configOptions
      } else if (update.sessionUpdate === 'usage_update') {
        usage = update
      }
    },
  }
}
