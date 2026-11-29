import type { Duplex } from 'node:stream'

import { toError } from '@tamery/shared/utils'
import {
  Context,
  Effect,
  Exit,
  Layer,
  ManagedRuntime,
  RcMap,
  Scope,
} from 'effect'
import type { Client } from 'ssh2'

import { connectionParts } from '../connection-parts'
import type { Destination, Forwarding } from '../forwarding'
import { forwardOut } from './docker'
import type { ConfirmHostKey } from './host-key'
import type { SshTunnel } from './params'
import { connectSsh } from './session'
import { tunnelSocket } from './socket'

const IDLE_TIMEOUT = 60_000

const HostKeyPrompt = Context.Reference<ConfirmHostKey>(
  'connection/HostKeyPrompt',
  { defaultValue: () => () => Promise.resolve(false) }
)

const make = Effect.gen(function* makeSshTunnels() {
  const context = yield* Effect.context<never>()
  const runFork = Effect.runForkWith(context)

  // WARN: A session lives while a channel holds it and for IDLE_TIMEOUT after the last one closes; one the host drops is forgotten so the next channel opens a new one.
  const sessions = yield* RcMap.make({
    idleTimeToLive: IDLE_TIMEOUT,
    lookup: (tunnel: SshTunnel) => {
      const forget = () => runFork(RcMap.invalidate(sessions, tunnel))
      return Effect.gen(function* openSession() {
        const confirmHostKey = yield* HostKeyPrompt
        const client = yield* Effect.acquireRelease(
          Effect.tryPromise({
            catch: toError,
            try: () => connectSsh(tunnel, confirmHostKey),
          }),
          (connected) => Effect.sync(() => connected.end())
        )
        client.once('close', forget)
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => client.off('close', forget))
        )
        return client
      })
    },
  })

  const session = (tunnel: SshTunnel, confirmHostKey: ConfirmHostKey) =>
    RcMap.get(sessions, tunnel).pipe(
      Effect.tapError(() => RcMap.invalidate(sessions, tunnel)),
      Effect.provideService(HostKeyPrompt, confirmHostKey)
    )

  const channel = Effect.fn(function* channel(
    tunnel: SshTunnel,
    confirmHostKey: ConfirmHostKey,
    target: Destination
  ) {
    const scope = yield* Scope.make()
    return yield* session(tunnel, confirmHostKey).pipe(
      Effect.flatMap((client: Client) =>
        Effect.tryPromise({
          catch: toError,
          try: (): Promise<Duplex> =>
            forwardOut(client, target.host, target.port),
        })
      ),
      Effect.tap((opened) =>
        Effect.sync(() =>
          opened.once('close', () => runFork(Scope.close(scope, Exit.void)))
        )
      ),
      Scope.provide(scope),
      Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))
    )
  })

  // WARN: The string keeps the database's real host, so TLS verifies against it.
  const forwarding = Effect.fn(function* forwarding(
    connectionString: string,
    confirmHostKey: ConfirmHostKey
  ) {
    const parts = connectionParts.parse(connectionString)
    const tunnel = parts.ssh
    if (!tunnel) {
      return null
    }
    if (!parts.type) {
      return yield* Effect.fail(
        new Error('Unsupported connection string scheme')
      )
    }
    const target = {
      host: parts.host,
      port: Number(connectionParts.port(parts)),
    }
    yield* Effect.scoped(session(tunnel, confirmHostKey))
    const open = (to: Destination) =>
      tunnelSocket(
        Effect.runPromiseWith(context)(channel(tunnel, confirmHostKey, to))
      )
    return {
      encrypted: true,
      socket: () => open(target),
      socketTo: open,
    } satisfies Forwarding
  })

  return { forwarding }
})

export class SshTunnels extends Context.Service<
  SshTunnels,
  Effect.Success<typeof make>
>()('connection/SshTunnels') {
  static readonly layer = Layer.effect(this, make)
}

const runtime = ManagedRuntime.make(SshTunnels.layer)

export const tunnelForwarding = (
  connectionString: string,
  confirmHostKey: ConfirmHostKey
): Promise<Forwarding | null> =>
  runtime.runPromise(
    Effect.andThen(SshTunnels, (tunnels) =>
      tunnels.forwarding(connectionString, confirmHostKey)
    )
  )
