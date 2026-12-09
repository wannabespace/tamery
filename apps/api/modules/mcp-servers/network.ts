import { isPublicEndpoint, publicFetch } from '@tamery/ai/server/models'
import type { McpFetch } from '@tamery/shared/ai/mcp-servers'
import { Context, Layer } from 'effect'
import type { Effect } from 'effect'

export class McpServersNetwork extends Context.Service<
  McpServersNetwork,
  { fetch: McpFetch; isPublic: (url: string) => Effect.Effect<boolean> }
>()('mcp-servers/McpServersNetwork') {
  static readonly layer = Layer.succeed(this, {
    fetch: publicFetch,
    isPublic: isPublicEndpoint,
  })
}
