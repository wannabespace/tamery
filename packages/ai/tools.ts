import {
  COLUMN_VALUES_DESCRIPTION,
  EXPLAIN_DESCRIPTION,
  MCP_RESULT_LIMITS,
  SEARCH_SAVED_QUERIES_DESCRIPTION,
  SEARCH_SCHEMA_DESCRIPTION,
  UNTRUSTED_WEB_NOTE,
} from '@tamery/shared/ai/mcp'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { FILTER_OPERATORS } from '@tamery/shared/filters'
import type { InferUITools } from 'ai'
import { tool } from 'ai'
import { Effect, Schema } from 'effect'

import { asDatabaseData, toAiSchema } from './ai-schema'
import { chatLinkTools } from './chat-link-tools'
import { SCHEMA_NOTE_LIMIT } from './schema-notes'

const target = Schema.Struct({
  connectionId: Schema.String.annotate({
    description: 'Connection id from list_connections or a mention',
  }),
  resource: Schema.NullOr(Schema.String).annotate({
    description:
      "Resource (a database) of the connection; null for the connection's own database",
  }),
})

const statementInput = Schema.Struct({
  ...target.fields,
  statement: Schema.String.annotate({
    description:
      "SQL in the connection's own dialect, or one mongosh call on MongoDB",
  }),
})

const tableTarget = Schema.Struct({
  ...target.fields,
  schema: Schema.String.annotate({ description: 'Schema from list_tables' }),
  table: Schema.String,
})

const opened = Schema.Struct({ opened: Schema.Boolean })

const nullByDefault = (schema: Schema.NullOr<Schema.String>) =>
  schema.pipe(
    Schema.optionalKey,
    Schema.withDecodingDefaultKey(Effect.succeed(null))
  )

export const SKIPPED =
  'Auto mode did not run this change: it was not sure the change is what the user asked for. The user can run it from its card.'

export const resultSetsType = Schema.mutable(
  Schema.Array(
    Schema.Struct({
      affectedRows: Schema.NullOr(Schema.Finite),
      columns: Schema.mutable(Schema.Array(Schema.String)),
      rows: Schema.mutable(
        Schema.Array(Schema.mutable(Schema.Array(Schema.Unknown)))
      ),
      truncated: Schema.Boolean,
    })
  )
)

export const chatTools = {
  ...chatLinkTools,
  ask_user: tool({
    description:
      'Ask the user one to four questions when a choice is theirs and changes what you do next: which of several matching rows or tables they mean, how to treat a case the request leaves open, which of two approaches they want. Never ask what you can find out with your other tools. Give each question two to five short answers to pick from; the user can always write their own instead. Your turn pauses until they answer, and the output holds each question with the answers they chose or wrote.',
    inputSchema: toAiSchema(
      Schema.Struct({
        questions: Schema.mutable(
          Schema.Array(
            Schema.Struct({
              description: nullByDefault(
                Schema.NullOr(Schema.String).annotate({
                  description: 'One line of context under the question',
                })
              ),
              multiple: Schema.Boolean.annotate({
                description: 'True when several answers may apply together',
              }).pipe(
                Schema.optionalKey,
                Schema.withDecodingDefaultKey(Effect.succeed(false))
              ),
              options: Schema.mutable(
                Schema.Array(
                  Schema.Struct({
                    description: nullByDefault(Schema.NullOr(Schema.String)),
                    label: Schema.String.annotate({
                      description: 'A short answer, a few words',
                    }),
                  })
                )
              ),
              question: Schema.String,
            })
          )
        ),
      })
    ),
    outputSchema: toAiSchema(
      Schema.Struct({
        answers: Schema.mutable(
          Schema.Array(
            Schema.Struct({
              answer: Schema.mutable(Schema.Array(Schema.String)),
              question: Schema.String,
            })
          )
        ),
      })
    ),
  }),
  column_values: tool({
    description: COLUMN_VALUES_DESCRIPTION,
    inputSchema: toAiSchema(
      Schema.Struct({ ...tableTarget.fields, column: Schema.String })
    ),
    outputSchema: toAiSchema(Schema.Unknown),
    toModelOutput: asDatabaseData,
  }),
  combine: tool({
    description:
      "Run SQLite over result sets this chat already fetched, to join, compare or aggregate rows across connections or queries without matching them by hand. Each input loads one result (its query or execute call's toolCallId) as a table under the name you give it; then statement runs in SQLite's dialect over those tables. Values keep the types they came with; dates are text.",
    inputSchema: toAiSchema(
      Schema.Struct({
        inputs: Schema.mutable(
          Schema.Array(
            Schema.Struct({ name: Schema.String, toolCallId: Schema.String })
          )
        ),
        statement: Schema.String,
      })
    ),
    outputSchema: toAiSchema(resultSetsType),
    toModelOutput: asDatabaseData,
  }),
  create_share: tool({
    description:
      "Open the table's share dialog in Tamery for the user, showing the table as it is now: the dialog applies the filters the table has open, and `filters` says how many (open it with open_table first to share a filtered view). The user picks the link's settings and saves it; nothing is shared until they do.",
    inputSchema: toAiSchema(tableTarget),
    outputSchema: toAiSchema(
      Schema.Struct({ ...opened.fields, filters: Schema.Finite })
    ),
  }),
  describe_table: tool({
    description:
      'Describe one table or view: its columns (type, nullability, default, enum values), constraints (primary key, foreign keys with what they reference, unique, check) and indexes.',
    inputSchema: toAiSchema(tableTarget),
    outputSchema: toAiSchema(Schema.Unknown),
    toModelOutput: asDatabaseData,
  }),
  execute: tool({
    description: `Run one SQL statement that changes data or schema, in the connection's own dialect. Nothing runs until the user approves it in the chat; a declined statement comes back as an error, so never retry it unchanged. Wrap several statements in BEGIN … COMMIT to run them as one transaction, except on ClickHouse. Use query for reads. ${MCP_RESULT_LIMITS}`,
    inputSchema: toAiSchema(statementInput),
    outputSchema: toAiSchema(resultSetsType),
    toModelOutput: asDatabaseData,
  }),
  export_result: tool({
    description:
      'Download the rows of a query result already in this chat as a CSV or JSON file for the user. Name the result by the toolCallId of its query or execute call.',
    inputSchema: toAiSchema(
      Schema.Struct({
        format: Schema.Literals(['csv', 'json']),
        toolCallId: Schema.String,
      })
    ),
    outputSchema: toAiSchema(Schema.Struct({ exported: Schema.Finite })),
  }),
  explain: tool({
    description: EXPLAIN_DESCRIPTION,
    inputSchema: toAiSchema(
      Schema.Struct({ ...statementInput.fields, analyze: Schema.Boolean })
    ),
    outputSchema: toAiSchema(resultSetsType),
    toModelOutput: asDatabaseData,
  }),
  list_connections: tool({
    description:
      "List the user's database connections: id, name, engine and the resources (databases) opened in each.",
    inputSchema: toAiSchema(Schema.Record(Schema.String, Schema.Never)),
    outputSchema: toAiSchema(Schema.Unknown),
    toModelOutput: asDatabaseData,
  }),
  list_tables: tool({
    description:
      'List the schemas of a connection with their tables and views. In MySQL and ClickHouse a schema is a database. Pass a schema to list only that one on a large database, or null for all.',
    inputSchema: toAiSchema(
      Schema.Struct({ ...target.fields, schema: Schema.NullOr(Schema.String) })
    ),
    outputSchema: toAiSchema(Schema.Unknown),
    toModelOutput: asDatabaseData,
  }),
  open_query: tool({
    description:
      'Open SQL in a new Query tab in Tamery, for the user to read, change and run. It does not run it.',
    inputSchema: toAiSchema(statementInput),
    outputSchema: toAiSchema(opened),
  }),
  open_table: tool({
    description:
      "Open a table in Tamery with filters and a sort, so the user sees and edits its rows in the table view. Filters are ANDed; values are a list (one value for most operators, several for in and notIn, none for isNull and isNotNull). This replaces the table's current filters and sort.",
    inputSchema: toAiSchema(
      Schema.Struct({
        ...tableTarget.fields,
        filters: Schema.mutable(
          Schema.Array(
            Schema.Struct({
              column: Schema.String,
              operator: Schema.Literals(FILTER_OPERATORS),
              values: Schema.mutable(Schema.Array(Schema.Unknown)),
            })
          )
        ),
        orderBy: Schema.mutable(
          Schema.Array(
            Schema.Struct({
              column: Schema.String,
              direction: Schema.Literals(['ASC', 'DESC']),
            })
          )
        ),
      })
    ),
    outputSchema: toAiSchema(opened),
  }),
  propose_note: tool({
    description:
      'Save a note about the database: a fact its schema does not say, learned from the data or the user, e.g. "amounts are in cents" or "status 3 means refunded". It is about the whole database (schema and table null), a table (column null) or one column. It is saved at once and every later AI prompt about the database reads it; the user can edit or delete it in Settings. Never note what the schema already says or what is already noted.',
    inputSchema: toAiSchema(
      Schema.Struct({
        ...target.fields,
        column: Schema.NullOr(Schema.String),
        note: Schema.String.check(Schema.isMaxLength(SCHEMA_NOTE_LIMIT)),
        schema: Schema.NullOr(Schema.String),
        table: Schema.NullOr(Schema.String),
      })
    ),
    outputSchema: toAiSchema(
      Schema.Struct({
        note: Schema.NullOr(Schema.String),
        saved: Schema.Boolean,
      })
    ),
  }),
  query: tool({
    description: `Run one read-only SQL statement in the connection's own dialect; statements that write are rejected. ${MCP_RESULT_LIMITS} The user sees the rows as a table under your call, so never repeat them in your answer.`,
    inputSchema: toAiSchema(statementInput),
    outputSchema: toAiSchema(resultSetsType),
    toModelOutput: asDatabaseData,
  }),
  search_saved_queries: tool({
    description: SEARCH_SAVED_QUERIES_DESCRIPTION,
    inputSchema: toAiSchema(
      Schema.Struct({ ...target.fields, query: Schema.String })
    ),
    outputSchema: toAiSchema(Schema.Unknown),
    toModelOutput: asDatabaseData,
  }),
  search_schema: tool({
    description: SEARCH_SCHEMA_DESCRIPTION,
    inputSchema: toAiSchema(
      Schema.Struct({ ...target.fields, query: Schema.String })
    ),
    outputSchema: toAiSchema(Schema.Unknown),
    toModelOutput: asDatabaseData,
  }),
  web_search: tool({
    description:
      "Search the web and get a short answer with its sources: documentation, versions, error messages, public facts the database cannot tell. The query leaves Tamery for a search engine, so write it from general terms only and never put rows, values, names or anything else read from the user's databases in it. Ask one self-contained question per call.",
    inputSchema: toAiSchema(
      Schema.Struct({
        query: Schema.String.annotate({
          description:
            'A self-contained question, e.g. "Which PostgreSQL version added MERGE"',
        }),
      })
    ),
    outputSchema: toAiSchema(
      Schema.Struct({
        answer: Schema.String,
        sources: Schema.mutable(
          Schema.Array(
            Schema.Struct({ title: Schema.String, url: Schema.String })
          )
        ),
      })
    ),
    toModelOutput: ({ output }) => ({
      type: 'text' as const,
      value: `${UNTRUSTED_WEB_NOTE}\n${JSON.stringify(output)}`,
    }),
  }),
}

/** WARN(race): Another window reruns an unanswered call only when it is named here, so list only tools that change nothing; every other call is held an hour and runs once. */
export const RESUMABLE_TOOLS: ReadonlySet<string> = new Set<
  keyof typeof chatTools
>([
  'column_values',
  'combine',
  'describe_table',
  'explain',
  'list_connections',
  'list_tables',
  'query',
  'read_chat',
  'search_chats',
  'search_saved_queries',
  'search_schema',
  'web_search',
])

export type ChatTools = InferUITools<typeof chatTools>

// oxlint-disable-next-line typescript/consistent-type-definitions -- UIMessage needs an index-signature-compatible map, which an interface is not
export type ChatDataParts = {
  chat: { chatId: string; title: string }
  connection: typeof target.Type & { name: string; type: ConnectionType }
  sender: { chatId: string; title: string | null }
  skill: { instructions: string; name: string; source: string }
  sql: typeof target.Type & {
    error: string | null
    output: typeof resultSetsType.Type | null
    statement: string
    toolCallId: string | null
  }
  table: typeof target.Type & {
    definition: unknown
    schema: string
    table: string
  }
}
