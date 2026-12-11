import type { Duration } from 'effect'
import {
  Cause,
  Context,
  Effect,
  Fiber,
  FiberMap,
  Layer,
  Semaphore,
} from 'effect'
import type { IpcMainInvokeEvent } from 'electron'

import { FolderFailed } from '../errors'
import { readShellEnv } from '../shell-env'
import { confirmCommand, forgetVerdict } from './folders'
import type { Output } from './shell'
import { makeOutput, runShell } from './shell'

interface CommandRequest {
  chatId: string
  command: string
  connectionId: string
  toolCallId: string
}

const STOPPED = new FolderFailed({ message: 'The user stopped this command.' })

export const makeCommands = (options: {
  confirm: typeof confirmCommand
  env: Effect.Effect<NodeJS.ProcessEnv>
  runTime?: Duration.Input
}) =>
  Effect.gen(function* make() {
    const shellEnv = yield* Effect.cached(options.env)
    const running = yield* FiberMap.make<string>()
    const starting = yield* Semaphore.make(1)

    const stopCommand = (toolCallId: string) =>
      Effect.andThen(
        Effect.sync(() => forgetVerdict(toolCallId)),
        FiberMap.remove(running, toolCallId)
      )

    const run = Effect.fn(function* run(
      request: CommandRequest,
      output: Output,
      event?: IpcMainInvokeEvent
    ) {
      const root = yield* options.confirm(request, event)
      return yield* runShell({
        command: request.command,
        env: yield* shellEnv,
        output,
        root,
        runTime: options.runTime,
      })
    })

    const start = Effect.fn(function* start(
      request: CommandRequest,
      output: Output,
      event?: IpcMainInvokeEvent
    ) {
      // WARN(contract): A provider may reuse a call's id in another chat; joining would answer with that command's output.
      if (yield* FiberMap.has(running, request.toolCallId)) {
        return yield* new FolderFailed({
          message: 'Another command is still running. Try again.',
        })
      }
      return yield* FiberMap.run(
        running,
        request.toolCallId,
        run(request, output, event)
      )
    })

    return {
      runCommand: Effect.fn(function* runCommand(
        request: CommandRequest,
        event?: IpcMainInvokeEvent
      ) {
        const sender = event?.sender
        const output = makeOutput(yield* shellEnv)
        const leave = () => Effect.runFork(stopCommand(request.toolCallId))
        const leaveOnNavigation = (
          details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>
        ) => {
          if (details.isMainFrame && !details.isSameDocument) {
            leave()
          }
        }
        // WARN(race): Listen before the dialog: a window closed or reloaded while it is open must still end the command.
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            sender?.once('destroyed', leave)
            sender?.on('did-start-navigation', leaveOnNavigation)
          }),
          () =>
            Effect.sync(() => {
              sender?.off('destroyed', leave)
              sender?.off('did-start-navigation', leaveOnNavigation)
            })
        )
        const fiber = yield* start(request, output, event).pipe(
          Semaphore.withPermit(starting)
        )
        return yield* Fiber.join(fiber).pipe(
          Effect.map((ended) => ({ ...ended, ...output.read() })),
          Effect.catchCause((cause) => {
            if (!Cause.hasInterruptsOnly(cause)) {
              return Effect.failCause(cause)
            }
            return output.hasStarted()
              ? Effect.succeed({
                  exitCode: null,
                  stoppedBy: 'user' as const,
                  ...output.read(),
                })
              : Effect.fail(STOPPED)
          })
        )
      }, Effect.scoped),
      stopCommand,
    }
  })

/** WARN(race): A layer, so quitting disposes it and ends the commands still running. */
export class Commands extends Context.Service<
  Commands,
  Effect.Success<ReturnType<typeof makeCommands>>
>()('desktop/Commands') {
  static readonly layer = Layer.effect(
    this,
    makeCommands({ confirm: confirmCommand, env: readShellEnv() })
  )
}
