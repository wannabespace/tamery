import { AiCredits } from '~/modules/account/ai-credits'

import { ProvidersSettings } from './ai-providers'
import { ChatCompaction } from './chat-compaction'
import { McpServersSettings } from './mcp-servers'

export const AiSettings = () => (
  <>
    <ProvidersSettings />
    <McpServersSettings />
    <ChatCompaction />
    <AiCredits />
  </>
)
