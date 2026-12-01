import type { Duplex } from 'node:stream'
import { text } from 'node:stream/consumers'

import { Cache, Duration, Effect, Redacted } from 'effect'
import type { Client, ClientChannel } from 'ssh2'

import type { SshTunnelError } from './errors'
import { ChannelOpenFailed } from './errors'
import { tunnelError } from './params'

// WARN(engine): Only a name the SSH host could not resolve falls back to Docker; covers glibc, musl and BSD getaddrinfo wording.
const UNRESOLVED = /resol|not known|no address/iu

const LOOKUP_TIMEOUT = '5 seconds'

// WARN(engine): Only single quotes and a pipe, so a fish or csh login shell runs it too; the host never enters the command.
const LIST_CONTAINERS = `docker ps -q | xargs docker inspect -f '{{.Name}} {{index .Config.Labels "com.docker.compose.service"}}{{range .NetworkSettings.Networks}} {{.IPAddress}}{{end}}'`

const listContainers = (client: Client) =>
  Effect.callback<ClientChannel, Error>((resume) => {
    client.exec(LIST_CONTAINERS, (failure, channel) => {
      resume(failure ? Effect.fail(failure) : Effect.succeed(channel))
    })
  }).pipe(
    Effect.andThen((channel) =>
      Effect.tryPromise(() =>
        Promise.all([text(channel), text(channel.stderr)])
      ).pipe(
        Effect.onInterrupt(() => Effect.sync(() => channel.close())),
        Effect.timeout(LOOKUP_TIMEOUT)
      )
    ),
    Effect.orElseSucceed((): [string, string] => ['', ''])
  )

const lookUp = Effect.fn(function* lookUp(
  client: Client,
  host: string
): Effect.fn.Return<string | null, SshTunnelError> {
  const [inspected, errors] = yield* listContainers(client)
  if (/permission denied/iu.test(errors)) {
    return yield* tunnelError(
      `The SSH host can't resolve ${host}, and your SSH user can't run docker there to look for a container of that name. Add the user to the docker group.`
    )
  }
  const containers = inspected
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [name = '', service = '', ...addresses] = line.split(' ')
      return { address: addresses.find(Boolean), name: name.slice(1), service }
    })
  const named = containers.find((container) => container.name === host)
  const ofService = containers.filter((container) => container.service === host)
  if (!named && ofService.length > 1) {
    return yield* tunnelError(
      `Several containers run the service ${host}: ${ofService.map((container) => container.name).join(', ')}. Use the container name as the host.`
    )
  }
  return (named ?? ofService[0])?.address ?? null
})

// WARN(race): Per session and only while a lookup runs: concurrent channels to one host share it, and a later one asks again, so a restarted container's new address is found.
export const containerForwarder = Effect.fn(function* containerForwarder(
  client: Client
) {
  const addresses = yield* Cache.make({
    capacity: 100,
    lookup: (host: string) => lookUp(client, host),
    timeToLive: Duration.zero,
  })
  const forward = (host: string, port: number) =>
    Effect.callback<Duplex, ChannelOpenFailed>((resume) => {
      client.forwardOut('127.0.0.1', 0, host, port, (failure, channel) => {
        resume(
          failure
            ? Effect.fail(
                new ChannelOpenFailed({
                  cause: Redacted.make(failure),
                  message: failure.message,
                })
              )
            : Effect.succeed(channel)
        )
      })
    })

  return {
    forwardOut: (host: string, port: number) =>
      forward(host, port).pipe(
        Effect.catchTag(
          'ChannelOpenFailed',
          Effect.fn(function* resolveAsContainer(refused) {
            if (!UNRESOLVED.test(refused.message)) {
              return yield* refused
            }
            const address = yield* Cache.get(addresses, host)
            if (!address) {
              return yield* refused
            }
            return yield* forward(address, port)
          })
        )
      ),
  }
})
