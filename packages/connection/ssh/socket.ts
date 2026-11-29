import type { Duplex } from 'node:stream'
import { duplexPair } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { toError } from '@tamery/shared/utils'
import type { Scope } from 'effect'
import { Cause, Effect, Exit } from 'effect'

// WARN: An ssh2 channel emits 'close' only once its readable side ends, so drain it or the session counts it open forever.
const close = (channel: Duplex) => channel.resume().destroy()

// WARN: pg and mysql2 take their socket synchronously; pg, tedious and Node's HTTP agent call the no-op methods unguarded.
export const tunnelSocket = <E extends Error>(
  open: Effect.Effect<Duplex, E, Scope.Scope>
) => {
  const [socket, inner] = duplexPair()
  const self = () => socket
  const attach = Effect.scoped(
    Effect.gen(function* attach() {
      // WARN: Not interruptible: a channel still opening when the socket is destroyed is closed once it arrives, never left open.
      const channel = yield* Effect.acquireRelease(open, (opened) =>
        Effect.sync(() => close(opened))
      )
      // WARN: The caller attaches its listeners only after this returns, so an already-open channel must not connect the socket before then.
      yield* Effect.yieldNow
      yield* Effect.sync(() => socket.emit('connect'))
      yield* Effect.tryPromise({
        catch: toError,
        try: () => pipeline(inner, channel, inner),
      })
    })
  ).pipe(
    Effect.exit,
    Effect.andThen((exit) =>
      Effect.sync(() =>
        socket.destroy(
          Exit.isFailure(exit) ? toError(Cause.squash(exit.cause)) : undefined
        )
      )
    )
  )
  // WARN: A destroyed pair side doesn't destroy the other on Electron's Node, so the socket's own close stops the fiber.
  const fiber = Effect.runFork(attach)
  socket.once('close', () => fiber.interruptUnsafe())
  return Object.assign(socket, {
    connect: self,
    ref: self,
    setKeepAlive: self,
    setNoDelay: self,
    setTimeout: self,
    unref: self,
  })
}
