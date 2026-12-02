import { Layer } from 'effect'

import { McpServers } from './mcp-servers'
import { McpServersNetwork } from './network'

export { McpServers } from './mcp-servers'

export const mcpServersLayer = McpServers.layer.pipe(
  Layer.provide(McpServersNetwork.layer)
)
