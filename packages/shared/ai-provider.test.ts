import { describe, expect, it } from 'bun:test'

import { AGENT_PRESETS, getAgentFamily } from './ai-provider'

describe('getAgentFamily', () => {
  it.each(AGENT_PRESETS)('resolves $name to $family', ({ command, family }) => {
    expect(getAgentFamily(command.split(' '))).toBe(family)
  })
})
