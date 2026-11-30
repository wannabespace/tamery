import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import type { AddressInfo, Server, Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { Effect, FiberSet } from 'effect'

interface SocksServer extends Server {
  useAuth: (auth: unknown) => void
}

interface Socks {
  auth: {
    UserPassword: (
      check: (
        user: string,
        password: string,
        done: (ok: boolean) => void
      ) => void
    ) => unknown
  }
  createServer: (
    onConnection: (
      target: { dstAddr: string; dstPort: number },
      accept: (intercept: true) => Socket | undefined
    ) => void
  ) => SocksServer
}

const LOOPBACK = '127.0.0.1'

const secret = () => randomBytes(24).toString('hex')

export type OpenChannel = (target: { host: string; port: number }) => Duplex

// WARN: Binds loopback only, with per-tunnel random credentials, so no other local process can use the proxy; it stops listening and drops its connections with the scope.
export const socksProxy = Effect.fn(function* socksProxy(open: OpenChannel) {
  const socks = createRequire(import.meta.url)('@mongodb-js/socksv5') as Socks
  const proxyUsername = secret()
  const proxyPassword = secret()
  const connections = yield* FiberSet.make()
  const run = yield* FiberSet.runtime(connections)<never>()
  const server = yield* Effect.acquireRelease(
    Effect.promise(async () => {
      const listening = socks.createServer(({ dstAddr, dstPort }, accept) => {
        const client = accept(true)
        if (!client) {
          return
        }
        run(
          Effect.acquireRelease(
            Effect.try(() => open({ host: dstAddr, port: dstPort })),
            (channel) => Effect.sync(() => channel.destroy())
          ).pipe(
            Effect.andThen((channel) =>
              Effect.tryPromise((signal) =>
                pipeline(client, channel, client, { signal })
              )
            ),
            Effect.scoped,
            Effect.ensuring(Effect.sync(() => client.destroy())),
            Effect.ignore
          )
        )
      })
      listening.useAuth(
        socks.auth.UserPassword((user, password, done) =>
          done(user === proxyUsername && password === proxyPassword)
        )
      )
      listening.listen(0, LOOPBACK)
      await once(listening, 'listening')
      return listening
    }),
    (listening) => Effect.sync(() => listening.close())
  )
  const { port } = server.address() as AddressInfo
  return {
    options: {
      proxyHost: LOOPBACK,
      proxyPassword,
      proxyPort: port,
      proxyUsername,
    },
  }
})
