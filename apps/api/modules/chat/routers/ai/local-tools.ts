import { MAX_MCP_SERVERS } from '@tamery/shared/mcp-servers'
import { Schema } from 'effect'

/** WARN(security): A desktop window lists the tools of servers on its own computer; the API only takes them for that user's own local servers. */
export const localTools = Schema.optionalKey(
  Schema.Array(
    Schema.Struct({
      serverId: Schema.String.check(Schema.isUUID(7)),
      tools: Schema.Array(
        Schema.Struct({
          description: Schema.String.check(Schema.isMaxLength(2000)),
          inputSchema: Schema.Record(Schema.String, Schema.Unknown),
          name: Schema.String.check(
            Schema.isMinLength(1),
            Schema.isMaxLength(200)
          ),
          readOnly: Schema.Boolean,
          title: Schema.NullOr(Schema.String.check(Schema.isMaxLength(200))),
        })
      ).check(Schema.isMaxLength(100)),
    })
  ).check(Schema.isMaxLength(MAX_MCP_SERVERS))
)
