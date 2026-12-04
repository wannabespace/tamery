import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { AddMcpServer } from './add-mcp-server'
import { ConnectMcpServer } from './connect-mcp-server'
import { ListMcpServers } from './list-mcp-servers'
import { RemoveMcpServer } from './remove-mcp-server'
import { SetMcpServerEnabled } from './set-mcp-server-enabled'

export const McpServersRpcs = RpcGroup.make(
  AddMcpServer,
  ConnectMcpServer,
  ListMcpServers,
  RemoveMcpServer,
  SetMcpServerEnabled
).middleware(RequestLog)
