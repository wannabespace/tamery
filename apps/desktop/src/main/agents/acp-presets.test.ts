import { expect, test } from 'bun:test'

import { AGENT_PRESETS } from '@tamery/shared/ai/provider'

import { getPresetCommand, toCurrentPreset } from './acp-presets'

const [preset] = AGENT_PRESETS
if (!preset) {
  throw new Error('No presets')
}
const current = getPresetCommand(preset)
const agent = { id: 'agent', name: 'Mine' }
const older = {
  args: ['@agentclientprotocol/claude-agent-acp@0.1.0'],
  command: 'npx',
}

test("an agent added from a preset runs the preset's current version", () => {
  expect(toCurrentPreset({ ...agent, ...older, preset: preset.id })).toEqual({
    ...agent,
    ...current,
    preset: preset.id,
  })
})

test('one saved before presets were remembered is told by its command', () => {
  expect(toCurrentPreset({ ...agent, ...current })).toMatchObject({
    preset: preset.id,
  })
})

test('a custom agent keeps the command the user confirmed', () => {
  expect(toCurrentPreset({ ...agent, ...older })).toEqual({
    ...agent,
    ...older,
  })
})
