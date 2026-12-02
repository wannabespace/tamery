import { mcpServers } from './routers/account/mcp-servers'
import { McpServersRpcs } from './rpcs'

export const mcpServersHandlers = McpServersRpcs.toLayer({
  'account.mcpServers.add': mcpServers.add,
  'account.mcpServers.connect': mcpServers.connect,
  'account.mcpServers.list': mcpServers.list,
  'account.mcpServers.remove': mcpServers.remove,
  'account.mcpServers.setEnabled': mcpServers.setEnabled,
})
