import { Effect } from 'effect'
import type { ManagedRuntime } from 'effect'
import type { IpcMain } from 'electron'

const isHandlerEffect = (
  value: unknown
): value is Effect.Effect<unknown, { message: string }> =>
  Effect.isEffect(value)

export const registerHandlers = (
  ipc: {
    ipcMain: Pick<IpcMain, 'handle'>
    runtime: ManagedRuntime.ManagedRuntime<never, never>
    isAppUrl: (url: string) => boolean
  },
  prefix: string,
  value: unknown
) => {
  if (typeof value === 'function' || Effect.isEffect(value)) {
    ipc.ipcMain.handle(prefix, (event, arg) => {
      if (!ipc.isAppUrl(event.senderFrame?.url ?? '')) {
        throw new Error(`Refused ${prefix} from outside the app`)
      }
      const result = Effect.isEffect(value) ? value : value(arg, event)
      // WARN(sync): A failure reaches the renderer as `String(error)`, whose prefix the preload strips only when it reads `Error: `.
      return isHandlerEffect(result)
        ? ipc.runtime.runPromise(
            result.pipe(
              Effect.mapError((failure) => new Error(failure.message))
            )
          )
        : result
    })
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      registerHandlers(ipc, `${prefix}.${key}`, nested)
    }
  }
}
