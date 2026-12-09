import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import path from 'node:path'

import type {
  AgentCall,
  AgentCallInput,
} from '@tamery/shared/ai/agent-activity'
import {
  AGENT_CALL_LIMIT,
  AgentCallInputSchema,
  AgentCallSchema,
  clipAgentCall,
  TAMERY_AI_AGENT,
} from '@tamery/shared/ai/agent-activity'
import {
  Clock,
  Context,
  Duration,
  Effect,
  FiberHandle,
  Layer,
  Option,
  Ref,
  Schema,
} from 'effect'
import { BrowserWindow } from 'electron'

import { storeWriteFailed } from '../errors'
import { createPrivateStore } from '../keys/private-store'

const SAVE_DELAY = Duration.seconds(1)

const decodeCalls = Schema.decodeUnknownOption(Schema.Array(AgentCallSchema))

const make = Effect.gen(function* makeAgentActivity() {
  const store = createPrivateStore<{ calls: unknown }>({
    clearInvalidConfig: true,
    defaults: { calls: [] },
    name: 'agent-activity',
  })
  // WARN(security): mcp-log.json holds agents' SQL in plain text and Clear never reaches it (#1089).
  yield* Effect.try(() =>
    rmSync(path.join(path.dirname(store.path), 'mcp-log.json'), {
      force: true,
    })
  ).pipe(Effect.ignore)
  const calls = yield* Ref.make(
    Option.getOrElse(decodeCalls(store.get('calls')), (): AgentCall[] => [])
  )
  const save = Effect.andThen(Ref.get(calls), (current) =>
    Effect.try({
      catch: storeWriteFailed,
      try: () => store.set('calls', current),
    })
  )
  const changed = Effect.sync(() => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send('agentActivity.changed')
    }
  })
  const pending = yield* FiberHandle.make()
  yield* Effect.addFinalizer(() =>
    Effect.andThen(FiberHandle.clear(pending), Effect.ignore(save))
  )

  const add = Effect.fn(function* add(
    input: AgentCallInput,
    { agent, source }: Pick<AgentCall, 'agent' | 'source'>
  ) {
    const at = yield* Clock.currentTimeMillis
    yield* Ref.update(calls, (current) =>
      [
        { ...clipAgentCall(input), agent, at, id: randomUUID(), source },
        ...current,
      ].slice(0, AGENT_CALL_LIMIT)
    )
    yield* FiberHandle.run(
      pending,
      Effect.sleep(SAVE_DELAY).pipe(
        Effect.andThen(Effect.ignore(save)),
        Effect.andThen(changed)
      ),
      { onlyIfMissing: true }
    )
  })

  return {
    clear: Effect.gen(function* clear() {
      yield* FiberHandle.clear(pending)
      yield* Ref.set(calls, [])
      yield* save
      yield* changed
    }),
    list: Ref.get(calls),
    record: (input: unknown) =>
      Effect.andThen(
        Schema.decodeUnknownEffect(AgentCallInputSchema)(input),
        (call) => add(call, { agent: TAMERY_AI_AGENT, source: 'chat' })
      ),
    recordMcp: (input: AgentCallInput, client: string) =>
      add(input, { agent: client, source: 'mcp' }),
  }
})

export class AgentActivity extends Context.Service<
  AgentActivity,
  Effect.Success<typeof make>
>()('desktop/AgentActivity') {
  static readonly layer = Layer.effect(this, make)
}
