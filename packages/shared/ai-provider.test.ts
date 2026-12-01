import { describe, expect, it } from 'bun:test'

import { AGENT_PRESETS, getAgentFamily } from './ai-provider'

describe('AGENT_PRESETS', () => {
  it.each(AGENT_PRESETS)('resolves $name to $family', ({ command, family }) => {
    expect(getAgentFamily(command.split(' '))).toBe(family)
  })

  it.each(AGENT_PRESETS)(
    'pins the $name package to a version',
    ({ command }) => {
      expect(command.split(' ')[1]).toMatch(/.@\d+\.\d+\.\d+$/u)
    }
  )
})
