import { AiMemorySettings } from './ai-memory'
import { ProvidersSettings } from './ai-providers'
import { ChatCompaction } from './chat-compaction'
import { McpServersSettings } from './mcp-servers'

export const AiSettings = () => (
  <>
    <ProvidersSettings />
    <McpServersSettings />
    <ChatCompaction />
    <AiMemorySettings />
  </>
)
