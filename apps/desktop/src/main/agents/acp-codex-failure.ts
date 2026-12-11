import type { SessionUpdate } from '@agentclientprotocol/sdk'

import type { AcpAgent } from './acp-agents'

const NOTICE = /^(?:Warning: |Config warning: |\*Context compacted)/u

// WARN(contract): The Codex preset ends a failed turn as a finished one, its error a last chunk lacking the `messageId` its answer had.
export const getCodexFailure = (
  agent: Pick<AcpAgent, 'preset'>,
  prompt: string,
  { last, sawMessageId }: { last: SessionUpdate | null; sawMessageId: boolean }
) => {
  if (
    agent.preset !== 'codex' ||
    !sawMessageId ||
    last?.sessionUpdate !== 'agent_message_chunk' ||
    last.content.type !== 'text' ||
    last.messageId ||
    prompt.startsWith('/') ||
    NOTICE.test(last.content.text)
  ) {
    return null
  }
  return last.content.text.trim() || null
}
