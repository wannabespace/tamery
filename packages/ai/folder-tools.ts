import {
  UNTRUSTED_COMMAND_NOTE,
  UNTRUSTED_FILE_NOTE,
} from '@tamery/shared/ai/mcp'
import { tool } from 'ai'
import { Schema } from 'effect'

import { toAiSchema } from './ai-schema'

const asData =
  (note: string) =>
  ({ output }: { output: unknown }) => ({
    type: 'text' as const,
    value: `${note}\n${JSON.stringify(output)}`,
  })

const asFileData = asData(UNTRUSTED_FILE_NOTE)

const path = Schema.String.annotate({
  description:
    'Path within the folder, e.g. src/db/schema.ts, or an absolute one outside it (~/ for home), which the user must allow first',
})

const folder = Schema.NullOr(Schema.String).annotate({
  description:
    "Folder to look in: null for the user's folder, a path within it, or an absolute one outside it (~/ for home), which the user must allow first",
})

const contains = Schema.NullOr(Schema.String).annotate({
  description:
    'Keep only files whose path contains this text, e.g. "migrations/" or ".sql"; null for all',
})

/** WARN(security): Offered only to a lead turn of a window with a folder: a subagent or another chat's message never reads the user's files. */
export const folderTools = {
  delete_file: tool({
    description:
      "Delete a file, never a folder. It waits for the user's Run unless Auto mode's check passes it; a declined one comes back as an error, so never retry it unchanged. Only when the user asks for it.",
    inputSchema: toAiSchema(Schema.Struct({ path })),
    outputSchema: toAiSchema(Schema.Struct({ deleted: Schema.Boolean })),
  }),
  edit_file: tool({
    description:
      "Change or create a text file. Nothing is written until the user presses Run on its card, which shows the change, or Auto mode's check passes it; a declined one comes back as an error, so never retry it unchanged. To change a file, read it first, then give the exact text to replace, found in it once; to create one, set oldText to null.",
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
      "List the files in a folder, as paths within the user's folder or absolute ones outside it. At most 500, marked truncated when there are more.",
    inputSchema: toAiSchema(Schema.Struct({ contains, folder })),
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
      'Read a text file from a line on. A long file comes back truncated: read on from a later line.',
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
  run_command: tool({
    description:
      "Run one shell command on the user's computer, in their folder. It waits for the user's Run unless Auto mode's check passes it; a declined one comes back as an error, so never retry it unchanged. It is up to 2,000 characters on 20 lines, gets no input and is stopped after 5 minutes (stoppedBy timeout), so never start a server, a watcher, a background job or anything that asks a question. Only the last 30,000 characters it prints come back, with secrets from the environment redacted.",
    inputSchema: toAiSchema(Schema.Struct({ command: Schema.String })),
    outputSchema: toAiSchema(
      Schema.Struct({
        exitCode: Schema.NullOr(Schema.Finite),
        output: Schema.String,
        stoppedBy: Schema.NullOr(Schema.Literals(['timeout', 'user'])),
        truncated: Schema.Boolean,
      })
    ),
    toModelOutput: asData(UNTRUSTED_COMMAND_NOTE),
  }),
  search_files: tool({
    description:
      'Find the lines that contain a text, in any letter case, across a folder: a table or column name, a function. At most 200, marked truncated when there are more.',
    inputSchema: toAiSchema(
      Schema.Struct({ contains, folder, text: Schema.String })
    ),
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

export const FOLDER_TOOLS = [
  'delete_file',
  'edit_file',
  'list_files',
  'read_file',
  'run_command',
  'search_files',
] as const satisfies (keyof typeof folderTools)[]

export const isFolderTool = (toolName: string) =>
  Object.hasOwn(folderTools, toolName)

export const isLocalChange = (toolName: string) =>
  toolName === 'delete_file' ||
  toolName === 'edit_file' ||
  toolName === 'run_command'
