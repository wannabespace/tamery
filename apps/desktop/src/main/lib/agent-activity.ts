import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import path from 'node:path'

import type { AgentCall } from '@tamery/shared/mcp'
import { silently } from '@tamery/shared/utils'

import { createPrivateStore } from './private-store'

const MAX_CALLS = 500

const store = createPrivateStore<{ calls: AgentCall[] }>({
  defaults: { calls: [] },
  name: 'agent-activity',
})

// WARN(security): The MCP-only log this one replaced kept SQL in plain text that Clear would never reach.
void silently(() =>
  rmSync(path.join(path.dirname(store.path), 'mcp-log.json'), { force: true })
)

let calls = store.get('calls')

const save = (next: AgentCall[]) => {
  calls = next
  void silently(() => store.set('calls', calls))
  return calls
}

export const agentActivity = {
  clear: () => save([]),
  list: () => calls,
  record: (call: Omit<AgentCall, 'id'>) => {
    save(
      [{ ...call, id: randomUUID() }, ...calls]
        .toSorted((a, b) => b.at - a.at)
        .slice(0, MAX_CALLS)
    )
  },
}
