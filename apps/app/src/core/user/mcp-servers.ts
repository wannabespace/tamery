import type { ListMcpServers } from '@tamery/api-contract/mcp-servers/list-mcp-servers'
import { getMcpToolLabel, getMcpToolName } from '@tamery/shared/ai/mcp-servers'
import { queryOptions, useQuery } from '@tanstack/react-query'
import type { Rpc } from 'effect/rpc'

import { useIsSignedIn } from '~/lib/auth'
import { queryClient } from '~/lib/query-client'
import { rpc } from '~/lib/rpc'

type RemoteServer = Rpc.Success<typeof ListMcpServers>[number]

export type McpServer =
  | (RemoteServer & { local: false })
  | {
      enabled: boolean
      id: string
      local: true
      name: string
      url: string
    }

export const mcpServersQueryOptions = rpc.ListMcpServers.queryOptions()

const LOCAL_KEY = ['mcp-servers', 'local']

export const localMcpServersQueryOptions = queryOptions({
  queryFn: () => window.electron?.mcpServers.list() ?? [],
  queryKey: [...LOCAL_KEY, 'list'],
})

/** WARN(contract): `null` tools means the server on this computer did not answer. */
export const localMcpToolsQueryOptions = queryOptions({
  queryFn: () => window.electron?.mcpServers.tools() ?? [],
  queryKey: [...LOCAL_KEY, 'tools'],
  staleTime: 60_000,
})

export const refreshMcpServers = () =>
  Promise.all([
    queryClient.invalidateQueries({
      queryKey: mcpServersQueryOptions.queryKey,
    }),
    queryClient.invalidateQueries({ queryKey: LOCAL_KEY }),
  ])

// WARN(contract): A server on this computer that fails to list leaves only its tools out; the turn still goes.
export const getLocalMcpTools = async () => {
  const listed = window.electron
    ? await queryClient.query(localMcpToolsQueryOptions).catch(() => [])
    : []
  return listed.flatMap(({ name, serverId, tools }) =>
    tools ? [{ name, serverId, tools }] : []
  )
}

type LocalTools = Awaited<ReturnType<typeof getLocalMcpTools>>

const findTool = (
  remote: readonly RemoteServer[],
  local: LocalTools,
  toolName: string
) => {
  const found = [
    ...remote.flatMap((server) =>
      server.enabled
        ? server.tools
            .filter(({ name }) => name === toolName)
            .map((tool) => ({
              server: { id: server.id, local: false, name: server.name },
              tool: { original: null, title: tool.title },
            }))
        : []
    ),
    ...local.flatMap(({ name, serverId, tools }) =>
      tools
        .filter((tool) => getMcpToolName(serverId, tool.name) === toolName)
        .map((tool) => ({
          server: { id: serverId, local: true, name },
          tool: { original: tool.name, title: getMcpToolLabel(tool) },
        }))
    ),
  ]
  return found.length === 1 ? (found[0] ?? null) : null
}

export const getMcpTool = async (toolName: string) =>
  findTool(
    await queryClient.query(mcpServersQueryOptions),
    await getLocalMcpTools(),
    toolName
  )

export const useMcpTool = (toolName: string) => {
  const isSignedIn = useIsSignedIn()
  const { data: remote = [] } = useQuery({
    ...mcpServersQueryOptions,
    enabled: isSignedIn,
  })
  const { data: local = [] } = useQuery({
    ...localMcpToolsQueryOptions,
    enabled: !!window.electron,
  })
  return findTool(
    remote,
    local.flatMap(({ name, serverId, tools }) =>
      tools ? [{ name, serverId, tools }] : []
    ),
    toolName
  )
}
