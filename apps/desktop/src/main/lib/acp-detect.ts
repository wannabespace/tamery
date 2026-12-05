import { access, constants } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

import { AGENT_PRESETS } from '@tamery/shared/ai/provider'
import { Effect, Option } from 'effect'

const WINDOWS_EXTENSIONS = ['.cmd', '.exe']

const isExecutable = (file: string) =>
  Effect.tryPromise(() => access(file, constants.X_OK)).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false)
  )

// WARN(security): Only looks for the file on the PATH and never runs it, since the PATH may hold anything.
export const hasProgram = Effect.fn(function* hasProgram(
  program: string,
  env: NodeJS.ProcessEnv
) {
  const extensions = process.platform === 'win32' ? WINDOWS_EXTENSIONS : ['']
  const files = (env.PATH ?? env.Path ?? '')
    .split(path.delimiter)
    .filter(Boolean)
    .flatMap((dir) =>
      extensions.map((extension) => path.join(dir, program + extension))
    )
  return Option.isSome(yield* Effect.findFirst(files, isExecutable))
})

export const unavailablePresets = (hasNpx: boolean): Record<string, string> =>
  hasNpx
    ? {}
    : Object.fromEntries(
        AGENT_PRESETS.map(({ id }) => [id, 'Needs Node.js (npx not found)'])
      )
