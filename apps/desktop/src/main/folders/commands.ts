import { Cause, Context, Effect, Fiber, FiberMap, Layer } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'

import { FolderFailed } from '../errors'
import { readShellEnv } from '../shell-env'
import { confirmCommand } from './folders'
import { runShell } from './shell'

interface CommandRequest {
  command: string
  connectionId: string
  toolCallId: string
}

const make = Effect.gen(function* makeCommands() {
  const shellEnv = yield* Effect.cached(readShellEnv())
  const running = yield* FiberMap.make<string>()

  const run = Effect.fn(function* run(
    request: CommandRequest,
    event?: IpcMainInvokeEvent
  ) {
    const root = yield* confirmCommand(request, event)
    return yield* runShell({
      command: request.command,
      env: yield* shellEnv,
      root,
    })
  })

  return {
    runCommand: Effect.fn(function* runCommand(
      request: CommandRequest,
      event?: IpcMainInvokeEvent
    ) {
      // WARN(contract): A provider may reuse a call's id in another chat; joining would answer with that command's output.
      if (yield* FiberMap.has(running, request.toolCallId)) {
        return yield* new FolderFailed({
          message: 'Another command is still running. Try again.',
        })
      }
      const fiber = yield* FiberMap.run(
        running,
        request.toolCallId,
        run(request, event)
      )
      return yield* Fiber.join(fiber).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.fail(
                new FolderFailed({ message: 'The user stopped this command.' })
              )
            : Effect.failCause(cause)
        )
      )
    }),
    stopCommand: (toolCallId: string) => FiberMap.remove(running, toolCallId),
  }
})

/** WARN(race): A layer, so quitting disposes it and ends the commands still running. */
export class Commands extends Context.Service<
  Commands,
  Effect.Success<typeof make>
>()('desktop/Commands') {
  static readonly layer = Layer.effect(this, make)
}
