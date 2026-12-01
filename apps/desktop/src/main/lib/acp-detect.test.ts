import { describe, expect, test } from 'bun:test'

import { unavailablePresets } from './acp-detect'

describe('unavailablePresets', () => {
  test('is empty when the launcher exists', () => {
    expect(unavailablePresets(() => true)).toEqual({})
  })

  test('names Node.js for every preset when npx is missing', () => {
    expect(unavailablePresets((program) => program !== 'npx')).toEqual({
      Codex: 'Needs Node.js (npx not found)',
      'Claude Code': 'Needs Node.js (npx not found)',
      'Gemini CLI': 'Needs Node.js (npx not found)',
      'Grok Build': 'Needs Node.js (npx not found)',
    })
  })

  test('looks up the launcher of each command', () => {
    const asked = new Set<string>()
    unavailablePresets((program) => {
      asked.add(program)
      return true
    })
    expect([...asked]).toEqual(['npx'])
  })
})
