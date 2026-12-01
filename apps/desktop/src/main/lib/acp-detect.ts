import { accessSync, constants } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { AGENT_PRESETS } from '@tamery/shared/ai-provider'

const WINDOWS_EXTENSIONS = ['.cmd', '.exe']

// WARN(security): Only looks for the file on the PATH and never runs it, since the PATH may hold anything.
export const hasProgram = (program: string, env: NodeJS.ProcessEnv) =>
  (env.PATH ?? env.Path ?? '').split(path.delimiter).some((dir) =>
    (process.platform === 'win32' ? WINDOWS_EXTENSIONS : ['']).some(
      (extension) => {
        try {
          accessSync(path.join(dir, program + extension), constants.X_OK)
          return true
        } catch {
          return false
        }
      }
    )
  )

export const unavailablePresets = (has: (program: string) => boolean) =>
  Object.fromEntries(
    AGENT_PRESETS.flatMap(({ command, name }) => {
      const launcher = command.split(' ')[0] ?? ''
      return has(launcher)
        ? []
        : [
            [
              name,
              `Needs ${launcher === 'npx' ? 'Node.js' : launcher} (${launcher} not found)`,
            ],
          ]
    })
  )
