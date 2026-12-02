import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import type { McpServerHeader } from '@tamery/shared/mcp-servers'
import { listMcpServerTools, toMcpToolResult } from '@tamery/shared/mcp-servers'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'
import { app } from 'electron'

import { McpServerFailed } from '../errors'

interface LocalServer {
  headers: McpServerHeader[]
  url: string
}

const withClient = <A>(
  server: LocalServer,
  work: (client: Client) => Promise<A>
) =>
  Effect.tryPromise({
    catch: (cause) => new McpServerFailed({ message: toError(cause).message }),
    try: async () => {
      const [{ Client: McpClient }, { StreamableHTTPClientTransport }] =
        await Promise.all([
          import('@modelcontextprotocol/sdk/client/index.js'),
          import('@modelcontextprotocol/sdk/client/streamableHttp.js'),
        ])
      const client = new McpClient({
        name: 'Tamery',
        version: app.getVersion(),
      })
      await client.connect(
        new StreamableHTTPClientTransport(new URL(server.url), {
          requestInit: {
            headers: server.headers.map(({ name, value }) => [name, value]),
          },
        })
      )
      try {
        return await work(client)
      } finally {
        await client.close()
      }
    },
  })

/** WARN(security): Runs servers on this computer for the window; the API never reaches them, and the window asks only for a tool call the model made. */
export const mcpServers = {
  call: ({
    args,
    name,
    server,
  }: {
    args: Record<string, unknown>
    name: string
    server: LocalServer
  }) =>
    withClient(server, async (client) => {
      const result = await client.callTool({ arguments: args, name })
      return toMcpToolResult(
        'toolResult' in result
          ? { structuredContent: { toolResult: result.toolResult } }
          : result
      )
    }),
  tools: (server: LocalServer) => withClient(server, listMcpServerTools),
}
