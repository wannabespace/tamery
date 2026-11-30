import { Context, Effect, Layer, RcMap, Redacted } from 'effect'
import type { Client } from 'ssh2'

import { connectionParts } from '../connection-parts'
import type { Destination, Forwarding } from '../forwarding'
import { forwarding } from '../forwarding'
import { containerForwarder } from './docker'
import type { SshTunnelError } from './errors'
import { HostKeyPromptFailed } from './errors'
import type { ConfirmHostKey } from './host-key'
import { HostKeyPrompt, HostKeyTrust } from './host-key'
import { KnownHostsFile } from './known-hosts'
import type { SshTunnel } from './params'
import { connectSsh } from './session'
import { tunnelSocket } from './socket'

const IDLE_TIMEOUT = '1 minute'

const awaitClose = (client: Client) =>
  Effect.callback<undefined>((resume) => {
    const closed = () => resume(Effect.succeed(undefined))
    client.once('close', closed)
    return Effect.sync(() => client.off('close', closed))
  })

const make = Effect.gen(function* makeSshTunnels() {
  // WARN: A session lives while a channel holds it and for IDLE_TIMEOUT after the last one closes; one the host drops is forgotten so the next channel opens a new one.
  const sessions: RcMap.RcMap<
    SshTunnel,
    Effect.Success<ReturnType<typeof containerForwarder>>,
    SshTunnelError
  > = yield* RcMap.make({
    idleTimeToLive: IDLE_TIMEOUT,
    lookup: Effect.fn(function* openSession(tunnel: SshTunnel) {
      const client = yield* connectSsh(tunnel)
      yield* Effect.forkScoped(
        awaitClose(client).pipe(
          Effect.andThen(RcMap.invalidate(sessions, tunnel))
        )
      )
      return yield* containerForwarder(client)
    }),
  })

  const session = (tunnel: SshTunnel) =>
    RcMap.get(sessions, tunnel).pipe(
      Effect.onError(() => RcMap.invalidate(sessions, tunnel))
    )

  const channel = Effect.fn(function* channel(
    tunnel: SshTunnel,
    target: Destination
  ) {
    const { forwardOut } = yield* session(tunnel)
    return yield* forwardOut(target.host, target.port)
  })

  // WARN: The string keeps the database's real host, so TLS verifies against it.
  const forward = Effect.fn(function* forward(connectionString: string) {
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
    const prompt = yield* HostKeyPrompt
    yield* Effect.scoped(session(tunnel))
    const open = (to: Destination) =>
      tunnelSocket(
        channel(tunnel, to).pipe(Effect.provideService(HostKeyPrompt, prompt))
      )
    return {
      encrypted: true,
      socket: () => open(target),
      socketTo: open,
    } satisfies Forwarding
  })

  return { forward }
})

export class SshTunnels extends Context.Service<
  SshTunnels,
  Effect.Success<typeof make>
>()('connection/SshTunnels') {
  static readonly layer = Layer.effect(this, make)
}

export const sshTunnelsLayer = SshTunnels.layer.pipe(
  Layer.provide(HostKeyTrust.layer),
  Layer.provide(KnownHostsFile.layer)
)

export const installSshTunnels = Effect.fn(function* installSshTunnels(
  confirmHostKey: (connectionString: string) => ConfirmHostKey
) {
  const tunnels = yield* SshTunnels
  forwarding.use((connectionString) =>
    tunnels.forward(connectionString).pipe(
      Effect.provideService(HostKeyPrompt, (question) =>
        confirmHostKey(connectionString)(question).pipe(
          Effect.catchDefect((cause) =>
            Effect.fail(
              new HostKeyPromptFailed({
                cause: Redacted.make(cause),
                message: "The SSH host key prompt couldn't be answered",
              })
            )
          )
        )
      )
    )
  )
})
