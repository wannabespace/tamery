import { Layer } from 'effect'

import { addMcpServerHandler } from './add-mcp-server'
import { connectMcpServerHandler } from './connect-mcp-server'
import { listMcpServersHandler } from './list-mcp-servers'
import { removeMcpServerHandler } from './remove-mcp-server'
import { setMcpServerEnabledHandler } from './set-mcp-server-enabled'

export const mcpServersHandlers = Layer.mergeAll(
  addMcpServerHandler,
  connectMcpServerHandler,
  listMcpServersHandler,
  removeMcpServerHandler,
  setMcpServerEnabledHandler
)
