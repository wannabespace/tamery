import type { AgentPreset } from '@tamery/shared/ai/provider'
import { AGENT_PRESETS } from '@tamery/shared/ai/provider'

import type { AcpAgent } from './acp-agents'

export const getPresetCommand = (preset: AgentPreset) => {
  const [command = '', ...args] = preset.command.split(' ')
  return { args, command }
}

// WARN(contract): An agent added from a preset runs that preset's current command, so bumping `AGENT_PRESETS` reaches it.
export const toCurrentPreset = (agent: AcpAgent): AcpAgent => {
  const saved = [agent.command, ...agent.args].join(' ')
  const preset = AGENT_PRESETS.find(({ command, id }) =>
    agent.preset ? id === agent.preset : command === saved
  )
  return preset
    ? { ...agent, ...getPresetCommand(preset), preset: preset.id }
    : agent
}
