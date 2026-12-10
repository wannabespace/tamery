import type { SessionUpdate } from '@agentclientprotocol/sdk'
import { getAgentFamily } from '@tamery/shared/ai/provider'

import type { AcpAgent } from './acp-agents'

const NOTICE = /^(?:Warning: |Config warning: |\*Context compacted)/u

// WARN(contract): Codex's adapter ends a failed turn as a finished one, its error the last text; only a real answer's text has a `messageId`.
export const getCodexFailure = (
  agent: Pick<AcpAgent, 'args' | 'command'>,
  prompt: string,
  last: SessionUpdate | null
) => {
  if (
    last?.sessionUpdate !== 'agent_message_chunk' ||
    last.content.type !== 'text' ||
    last.messageId ||
    prompt.startsWith('/') ||
    NOTICE.test(last.content.text) ||
    getAgentFamily([agent.command, ...agent.args]) !== 'OpenAI'
  ) {
    return null
  }
  return last.content.text.trim() || null
}
