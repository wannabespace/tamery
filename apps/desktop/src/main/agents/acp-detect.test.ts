import { describe, expect, test } from 'bun:test'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { AGENT_PRESETS } from '@tamery/shared/ai/provider'
import { Effect } from 'effect'

import { hasProgram, unavailablePresets } from './acp-detect'

const pathWith = async (programs: string[]) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'acp-detect-'))
  await Promise.all(
    programs.map(async (program) => {
      const file = path.join(dir, program)
      await writeFile(file, '')
      await chmod(file, 0o755)
    })
  )
  return { PATH: ['', dir].join(path.delimiter), dir }
}

test('every preset launches with npx', () => {
  expect(AGENT_PRESETS.every(({ command }) => command.startsWith('npx '))).toBe(
    true
  )
})

describe.skipIf(process.platform === 'win32')('acp-detect', () => {
  test('hasProgram finds an executable on the PATH and skips empty entries', async () => {
    const { PATH, dir } = await pathWith(['npx'])
    expect(await Effect.runPromise(hasProgram('npx', { PATH }))).toBe(true)
    expect(await Effect.runPromise(hasProgram('node', { PATH }))).toBe(false)
    await rm(dir, { recursive: true })
  })

  test('names Node.js for every preset when npx is missing', async () => {
    const { PATH, dir } = await pathWith(['gemini'])
    expect(await Effect.runPromise(unavailablePresets({ PATH }))).toEqual({
      'claude-code': 'Needs Node.js (npx not found)',
      codex: 'Needs Node.js (npx not found)',
      'gemini-cli': 'Needs Node.js (npx not found)',
      'grok-build': 'Needs Node.js (npx not found)',
    })
    await rm(dir, { recursive: true })
  })

  test('marks a preset whose own tool is not on the PATH', async () => {
    const { PATH, dir } = await pathWith(['npx', 'claude', 'codex'])
    expect(await Effect.runPromise(unavailablePresets({ PATH }))).toEqual({
      'gemini-cli': 'Not found',
      'grok-build': 'Not found',
    })
    await rm(dir, { recursive: true })
  })
})
