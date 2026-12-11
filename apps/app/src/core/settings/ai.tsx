import { AiMemorySettings } from './ai-memory'
import { ProvidersSettings } from './ai-providers'
import { ChatSettings } from './chat-settings'
import { McpServersSettings } from './mcp-servers'

export const AiSettings = () => (
  <>
    <ProvidersSettings />
    <McpServersSettings />
    <ChatSettings />
    <AiMemorySettings />
  </>
)
