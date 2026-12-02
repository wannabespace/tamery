import {
  MAX_MCP_SERVERS,
  MCP_SERVER_NAME_CHARS,
  MCP_TOOL_DESCRIPTION_CHARS,
  MCP_TOOL_SCHEMA_CHARS,
  MCP_TOOLS_PER_SERVER,
} from '@tamery/shared/mcp-servers'
import { Schema } from 'effect'

/** WARN(security): A desktop window lists the tools of servers on its own computer; they only describe tools to the model, which the window runs after Run. */
export const localTools = Schema.optionalKey(
  Schema.Array(
    Schema.Struct({
      name: Schema.String.check(
        Schema.isMinLength(1),
        Schema.isMaxLength(MCP_SERVER_NAME_CHARS)
      ),
      serverId: Schema.String.check(Schema.isUUID(7)),
      tools: Schema.Array(
        Schema.Struct({
          description: Schema.String.check(
            Schema.isMaxLength(MCP_TOOL_DESCRIPTION_CHARS)
          ),
          inputSchema: Schema.Record(Schema.String, Schema.Unknown).check(
            Schema.makeFilter(
              (schema) => JSON.stringify(schema).length <= MCP_TOOL_SCHEMA_CHARS
            )
          ),
          name: Schema.String.check(
            Schema.isMinLength(1),
            Schema.isMaxLength(200)
          ),
          title: Schema.NullOr(Schema.String.check(Schema.isMaxLength(200))),
        })
      ).check(Schema.isMaxLength(MCP_TOOLS_PER_SERVER)),
    })
  ).check(Schema.isMaxLength(MAX_MCP_SERVERS))
)
