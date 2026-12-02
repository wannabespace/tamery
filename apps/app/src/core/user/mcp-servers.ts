import { getMcpToolName } from '@tamery/shared/mcp-servers'
import type { McpServerTool } from '@tamery/shared/mcp-servers'
import { queryOptions, useQuery } from '@tanstack/react-query'

import { useIsSignedIn } from '~/lib/auth'
import type { ORPCOutputs } from '~/lib/orpc'
import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'

export type McpServer = ORPCOutputs['account']['mcpServers']['list'][number]

const NO_SERVERS: McpServer[] = []

export const mcpServersQueryOptions =
  orpc.account.mcpServers.list.queryOptions()

// WARN(security): Holds tokens and header values: never persisted, refetched on every use after a short while.
const accessQueryOptions = orpc.account.mcpServers.access.queryOptions({
  gcTime: 60_000,
  staleTime: 30_000,
})

export const getMcpAccess = () => queryClient.fetchQuery(accessQueryOptions)

export const getAgentMcpServers = async () => {
  const access = await getMcpAccess()
  return access.map(({ headers, name, url }) => ({ headers, name, url }))
}

/** WARN(contract): `null` tools means the server on this computer did not answer. */
export const localMcpToolsQueryOptions = queryOptions({
  queryFn: async () => {
    const access = await getMcpAccess()
    return Promise.all(
      access
        .filter(({ local }) => local)
        .map(async ({ headers, id, url }) => ({
          serverId: id,
          tools: await (window.electron?.mcpServers
            .tools({ headers, url })
            .catch((): McpServerTool[] | null => null) ?? null),
        }))
    )
  },
  queryKey: ['mcp-servers', 'local-tools'],
  staleTime: 60_000,
})

// WARN(contract): A server on this computer that fails to list leaves only its tools out; the turn still goes.
export const getLocalMcpTools = async () => {
  const listed = window.electron
    ? await queryClient.fetchQuery(localMcpToolsQueryOptions).catch(() => [])
    : []
  return listed.flatMap(({ serverId, tools }) =>
    tools ? [{ serverId, tools }] : []
  )
}

const findTool = (
  servers: McpServer[],
  local: { serverId: string; tools: McpServerTool[] | null }[],
  toolName: string
) => {
  for (const server of servers) {
    const tools = server.local
      ? (local.find(({ serverId }) => serverId === server.id)?.tools ?? []).map(
          (tool) => ({
            name: getMcpToolName(servers, server.id, tool.name),
            original: tool.name,
            readOnly: tool.readOnly,
            title: tool.title ?? tool.name,
          })
        )
      : server.tools.map((tool) => ({ ...tool, original: null }))
    const tool = tools.find(({ name }) => name === toolName)
    if (tool) {
      return { server, tool }
    }
  }
  return null
}

export const getMcpTool = async (toolName: string) =>
  findTool(
    await queryClient.fetchQuery(mcpServersQueryOptions),
    window.electron
      ? await queryClient.fetchQuery(localMcpToolsQueryOptions)
      : [],
    toolName
  )

export const useMcpServers = () => {
  const isSignedIn = useIsSignedIn()
  const { data = NO_SERVERS, isLoading } = useQuery({
    ...mcpServersQueryOptions,
    enabled: isSignedIn,
  })
  return { isLoading, mcpServers: data }
}

export const useMcpTool = (toolName: string) => {
  const { mcpServers } = useMcpServers()
  const { data: local = [] } = useQuery({
    ...localMcpToolsQueryOptions,
    enabled: !!window.electron && mcpServers.some((server) => server.local),
  })
  return findTool(mcpServers, local, toolName)
}
