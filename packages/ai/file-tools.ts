import { UNTRUSTED_FILE_NOTE } from '@tamery/shared/ai/mcp'
import { tool } from 'ai'
import { Schema } from 'effect'

import { toAiSchema } from './ai-schema'

const asFileData = ({ output }: { output: unknown }) => ({
  type: 'text' as const,
  value: `${UNTRUSTED_FILE_NOTE}\n${JSON.stringify(output)}`,
})

const path = Schema.String.annotate({
  description: 'Path within the folder, e.g. src/db/schema.ts',
})

const contains = Schema.NullOr(Schema.String).annotate({
  description:
    'Keep only files whose path contains this text, e.g. "migrations/" or ".sql"; null for all',
})

/** WARN(security): Offered only to a lead turn of a window with a folder: a subagent or another chat's message never reads the user's files. */
export const fileTools = {
  edit_file: tool({
    description:
      "Change or create a text file in the user's folder. Nothing is written until the user presses Run on its card, which shows the change; a declined one comes back as an error, so never retry it unchanged. To change a file, read it first, then give the exact text to replace, found in it once; to create one, set oldText to null.",
    inputSchema: toAiSchema(
      Schema.Struct({
        newText: Schema.String,
        oldText: Schema.NullOr(Schema.String),
        path,
      })
    ),
    outputSchema: toAiSchema(Schema.Struct({ saved: Schema.Boolean })),
  }),
  list_files: tool({
    description:
      "List the files in the user's folder, as paths within it. At most 500, marked truncated when there are more.",
    inputSchema: toAiSchema(Schema.Struct({ contains })),
    outputSchema: toAiSchema(
      Schema.Struct({
        files: Schema.mutable(Schema.Array(Schema.String)),
        truncated: Schema.Boolean,
      })
    ),
    toModelOutput: asFileData,
  }),
  read_file: tool({
    description:
      "Read a text file in the user's folder from a line on. A long file comes back truncated: read on from a later line.",
    inputSchema: toAiSchema(
      Schema.Struct({
        line: Schema.Finite.annotate({
          description: 'The line to start from, 1 for the whole file',
        }),
        path,
      })
    ),
    outputSchema: toAiSchema(
      Schema.Struct({ text: Schema.String, truncated: Schema.Boolean })
    ),
    toModelOutput: asFileData,
  }),
  search_files: tool({
    description:
      "Find the lines that contain a text, in any letter case, across the user's folder: a table or column name, a function. At most 200, marked truncated when there are more.",
    inputSchema: toAiSchema(Schema.Struct({ contains, text: Schema.String })),
    outputSchema: toAiSchema(
      Schema.Struct({
        matches: Schema.mutable(
          Schema.Array(
            Schema.Struct({
              line: Schema.Finite,
              path: Schema.String,
              text: Schema.String,
            })
          )
        ),
        truncated: Schema.Boolean,
      })
    ),
    toModelOutput: asFileData,
  }),
}

export const FILE_TOOLS = [
  'edit_file',
  'list_files',
  'read_file',
  'search_files',
] as const satisfies (keyof typeof fileTools)[]

export const isFileTool = (toolName: string) => toolName in fileTools
