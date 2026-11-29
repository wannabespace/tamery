import { Cache, Context, Duration, Effect, HashSet, Layer, Ref } from 'effect'

import type { HostKeyPromptFailed } from './errors'
import type { HostKeyStatus } from './known-hosts'
import { KnownHostsFile, knownHosts } from './known-hosts'

export interface HostKeyQuestion {
  fingerprint: string
  host: string
  keyType: string
}

export type ConfirmHostKey = (question: HostKeyQuestion) => Promise<boolean>

// WARN: The answer is a reference, not a service: it belongs to whoever opens the tunnel (a window, a terminal), and the default refuses.
export const HostKeyPrompt = Context.Reference<
  (question: HostKeyQuestion) => Effect.Effect<boolean, HostKeyPromptFailed>
>('connection/HostKeyPrompt', {
  defaultValue: () => () => Effect.succeed(false),
})

// WARN: No host or user: ~/.ssh/config resolves them, and these reach the AI diagnosis, which redacts only what the form holds.
export const HOST_KEY_REFUSALS: Record<
  Exclude<HostKeyStatus, 'known'>,
  string
> = {
  changed:
    "The SSH host presented a key that doesn't match known_hosts, so someone may be impersonating it. If its key changed on purpose, remove the old entry from ~/.ssh/known_hosts (or /etc/ssh/ssh_known_hosts) and connect again.",
  revoked: "The SSH host's key is revoked in known_hosts",
  unknown: "The SSH host's key wasn't trusted",
}

const getId = (name: string, encoded: string) => `${name} ${encoded}`

const make = Effect.gen(function* makeHostKeyTrust() {
  const file = yield* KnownHostsFile
  // WARN: A read-only known_hosts keeps no trusted key, so without this a tunnel reopening mid-query would prompt again.
  const trustedThisRun = yield* Ref.make(HashSet.empty<string>())
  // WARN: Only the answer in flight is shared, so racing connects to one host ask once; a declined key is asked again next time.
  const asking = yield* Cache.make({
    capacity: 100,
    lookup: Effect.fn(function* ask({
      encoded,
      hashed,
      name,
    }: {
      encoded: string
      hashed: boolean
      name: string
    }) {
      const key = Buffer.from(encoded, 'base64')
      const prompt = yield* HostKeyPrompt
      const confirmed = yield* prompt({
        host: name,
        ...knownHosts.describe(key),
      })
      if (confirmed) {
        yield* Ref.update(trustedThisRun, HashSet.add(getId(name, encoded)))
        yield* Effect.ignore(file.trust(name, key, { hashed }))
      }
      return confirmed
    }),
    timeToLive: Duration.zero,
  })

  return {
    // WARN: Security: a key trusted this run only stands in for a missing entry; a changed or revoked one still refuses it.
    check: Effect.fn(function* check(
      known: string,
      name: string,
      key: Buffer
    ): Effect.fn.Return<HostKeyStatus> {
      const status = knownHosts.check(known, name, key)
      if (status !== 'unknown') {
        return status
      }
      const trusted = yield* Ref.get(trustedThisRun)
      return HashSet.has(trusted, getId(name, key.toString('base64')))
        ? 'known'
        : status
    }),
    confirm: (name: string, key: Buffer, { hashed }: { hashed: boolean }) =>
      Cache.get(asking, { encoded: key.toString('base64'), hashed, name }),
  }
})

export class HostKeyTrust extends Context.Service<
  HostKeyTrust,
  Effect.Success<typeof make>
>()('connection/HostKeyTrust') {
  static readonly layer = Layer.effect(this, make)
}
