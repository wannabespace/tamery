import { describe, expect, test } from 'bun:test'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { AGENT_PRESETS } from '@tamery/shared/ai-provider'
import { Effect } from 'effect'

import { hasProgram, unavailablePresets } from './acp-detect'

describe('unavailablePresets', () => {
  test('is empty when npx exists', () => {
    expect(unavailablePresets(true)).toEqual({})
  })

  test('names Node.js for every preset when npx is missing', () => {
    expect(unavailablePresets(false)).toEqual({
      'claude-code': 'Needs Node.js (npx not found)',
      codex: 'Needs Node.js (npx not found)',
      'gemini-cli': 'Needs Node.js (npx not found)',
      'grok-build': 'Needs Node.js (npx not found)',
    })
  })

  test('every preset launches with npx', () => {
    expect(
      AGENT_PRESETS.every(({ command }) => command.startsWith('npx '))
    ).toBe(true)
  })
})

describe.skipIf(process.platform === 'win32')('hasProgram', () => {
  test('finds an executable on the PATH and skips empty entries', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'acp-detect-'))
    const file = path.join(dir, 'npx')
    await writeFile(file, '')
    await chmod(file, 0o755)
    const PATH = ['', dir].join(path.delimiter)
    expect(await Effect.runPromise(hasProgram('npx', { PATH }))).toBe(true)
    expect(await Effect.runPromise(hasProgram('node', { PATH }))).toBe(false)
    await rm(dir, { recursive: true })
  })
})
