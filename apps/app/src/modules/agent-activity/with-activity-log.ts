import {
  countRows,
  describeAgentCall,
  isMcpTool,
  TAMERY_AI_AGENT,
} from '@tamery/shared/mcp'
import { silently } from '@tamery/shared/utils'
import { Clock, Effect, Exit } from 'effect'

import { failureMessage } from '~/lib/abort'

export const withActivityLog = <A, E, R>(
  tool: string,
  args: Parameters<typeof describeAgentCall>[0],
  run: Effect.Effect<A, E, R>
) => {
  const record = globalThis.window?.electron?.agentActivity.record
  if (!record || !isMcpTool(tool)) {
    return run
  }
  return Effect.gen(function* logged() {
    const at = yield* Clock.currentTimeMillis
    return yield* run.pipe(
      Effect.onExit((exit) =>
        Clock.currentTimeMillis.pipe(
          Effect.map((endedAt) =>
            silently(() =>
              record({
                ...describeAgentCall(args),
                agent: TAMERY_AI_AGENT,
                at,
                durationMs: endedAt - at,
                error: Exit.isFailure(exit) ? failureMessage(exit.cause) : null,
                rows: Exit.isSuccess(exit) ? countRows(exit.value) : null,
                tool,
              })
            )
          )
        )
      )
    )
  })
}
