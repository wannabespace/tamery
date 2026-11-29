import { hasErrnoCode } from '@tamery/shared/errno'
import { noop, toError } from '@tamery/shared/utils'
import {
  Deferred,
  Effect,
  FiberHandle,
  FiberSet,
  Option,
  Redacted,
  Ref,
} from 'effect'
import type { ConnectConfig } from 'ssh2'

import { isInternetHost } from '../hosts'
import { AGENT_UNAVAILABLE, getSshConfig, toConnectAuth } from './config'
import { SshClientFailed } from './errors'
import type { SshTunnelError } from './errors'
import { HOST_KEY_REFUSALS, HostKeyTrust } from './host-key'
import { KnownHostsFile, knownHosts } from './known-hosts'
import type { SshTunnel } from './params'
import {
  SSH_AUTH_ERRORS,
  SSH_HOST_TIMEOUT,
  SSH_HOST_TIMEOUT_AT,
  SSH_HOST_UNREACHABLE,
  SSH_HOST_UNREACHABLE_AT,
  tunnelError,
} from './params'

const READY_TIMEOUT = '20 seconds'
const SSH2_KEY_ERROR =
  /^(?:Cannot parse privateKey|privateKey value does not contain)/u

const sshErrorMessage = (
  error: Error & { code?: string; level?: string },
  auth: ConnectConfig,
  { host, lost }: { host: string; lost: boolean }
) => {
  if (error.level === 'client-authentication') {
    return 'agent' in auth
      ? 'SSH authentication failed: the host accepted no key from your ssh-agent. Add yours with ssh-add, or pick another sign-in method.'
      : 'SSH authentication failed. Check the SSH user and credentials.'
  }
  if (error.level === 'agent') {
    return AGENT_UNAVAILABLE
  }
  if (error.level === 'client-timeout' || hasErrnoCode(error, 'ETIMEDOUT')) {
    return lost ? SSH_HOST_TIMEOUT : `${SSH_HOST_TIMEOUT_AT}${host}`
  }
  if (error.level === 'client-socket') {
    const code = error.code ?? 'connection failed'
    return lost
      ? `${SSH_HOST_UNREACHABLE}${code}`
      : `${SSH_HOST_UNREACHABLE_AT}${host}: ${code}`
  }
  return `SSH connection failed: ${error.message}`
}

// WARN: ssh2 names the passphrase in both its "no passphrase given" and "bad passphrase?" parse errors, and in nothing else.
const unreadableKey = ({ auth, passphrase }: SshTunnel, error: Error) => {
  if (!/passphrase/iu.test(error.message)) {
    return auth === 'keyPath'
      ? SSH_AUTH_ERRORS.keyFileNotAKey
      : SSH_AUTH_ERRORS.notAKey
  }
  return passphrase
    ? SSH_AUTH_ERRORS.passphraseWrong
    : SSH_AUTH_ERRORS.passphraseNeeded
}

const clientFailed = (cause: Error) =>
  new SshClientFailed({ cause: Redacted.make(cause), message: cause.message })

// WARN: The client lives as long as the scope it is opened in; a failed handshake closes it with that scope.
export const connectSsh = Effect.fn(function* connectSsh(tunnel: SshTunnel) {
  const {
    auth: credentials,
    hashKnownHosts,
    host,
    hostKeyName,
    port,
    username,
  } = yield* getSshConfig(tunnel)
  const auth = toConnectAuth(credentials)
  const knownHostsFile = yield* KnownHostsFile
  const hostKeys = yield* HostKeyTrust
  const known = yield* knownHostsFile.read
  const listedAlgorithms = knownHosts.listedAlgorithms(known, hostKeyName)
  const { Client: SshClient } = yield* Effect.promise(() => import('ssh2'))
  const client = yield* Effect.acquireRelease(
    Effect.sync(() => new SshClient().on('error', noop)),
    (opened) => Effect.sync(() => opened.end())
  )

  const handshake = yield* Deferred.make<
    undefined,
    SshClientFailed | SshTunnelError
  >()
  const settle = (
    exit: Effect.Effect<undefined, SshClientFailed | SshTunnelError>
  ) => Deferred.doneUnsafe(handshake, exit)
  // WARN: ssh2 emits only `close`, never `error`, when the host hangs up after its banner (LoginGraceTime during the host-key prompt).
  client
    .once('ready', () => settle(Effect.succeed(undefined)))
    .once('error', (error: Error) => settle(Effect.fail(clientFailed(error))))
    .once('close', () =>
      settle(
        Effect.fail(
          clientFailed(new Error('the SSH host closed the connection'))
        )
      )
    )

  const answered = yield* Ref.make(false)
  const verifiedKey = yield* Ref.make(Option.none<Buffer>())
  const timer = yield* FiberHandle.make()
  const startTimer = FiberHandle.run(
    timer,
    Effect.sleep(READY_TIMEOUT).pipe(
      Effect.andThen(
        Deferred.fail(
          handshake,
          clientFailed(
            Object.assign(new Error('Timed out while waiting for handshake'), {
              level: 'client-timeout',
            })
          )
        )
      )
    )
  )

  const isTrusted = Effect.fn(function* isTrusted(key: Buffer) {
    const verified = yield* Ref.get(verifiedKey)
    if (Option.isSome(verified)) {
      return verified.value.equals(key)
    }
    const status = yield* hostKeys.check(known, hostKeyName, key)
    if (status === 'known') {
      return true
    }
    if (status === 'unknown') {
      yield* FiberHandle.clear(timer)
      const trusted = yield* hostKeys.confirm(hostKeyName, key, {
        hashed: hashKnownHosts,
      })
      yield* startTimer
      if (trusted) {
        return true
      }
    }
    yield* Deferred.fail(handshake, tunnelError(HOST_KEY_REFUSALS[status]))
    return false
  })
  const verifyHostKey = Effect.fn(function* verifyHostKey(
    key: Buffer,
    verify: (valid: boolean) => void
  ) {
    yield* Ref.set(answered, true)
    const trusted = yield* isTrusted(key).pipe(
      Effect.orElseSucceed(() => false)
    )
    if (trusted) {
      yield* Ref.set(verifiedKey, Option.some(key))
    }
    verify(trusted)
  })
  // WARN: A prompt open when the connection ends is interrupted with it, so a late answer neither trusts nor writes a key.
  const runVerifier = yield* FiberSet.runtime(yield* FiberSet.make())<never>()

  const explain = Effect.fn(function* explain(failed: SshClientFailed) {
    const error = toError(Redacted.value(failed.cause))
    return yield* tunnelError(
      SSH2_KEY_ERROR.test(error.message)
        ? unreadableKey(tunnel, error)
        : sshErrorMessage(error, auth, {
            host,
            lost: !(yield* Ref.get(answered)) && isInternetHost(host),
          })
    )
  })

  // WARN: `connect` throws synchronously for an unparsable key; arming the timer or waiting first leaves an unawaited rejection that crashes the process.
  yield* Effect.try({
    catch: (cause) => clientFailed(toError(cause)),
    try: () =>
      client.connect({
        ...auth,
        algorithms: { serverHostKey: listedAlgorithms },
        host,
        // WARN: Returns undefined on purpose: ssh2 takes any other return value, a promise included, as the verdict.
        hostVerifier: (key: Buffer, verify: (valid: boolean) => void) => {
          runVerifier(verifyHostKey(key, verify))
        },
        keepaliveInterval: 10_000,
        port,
        // WARN: Replaced by the ready timer, which stops while the host-key prompt is open.
        readyTimeout: 0,
        username,
      }),
  }).pipe(Effect.catchTag('SshClientFailed', explain))
  yield* startTimer
  yield* Deferred.await(handshake).pipe(
    Effect.catchTag('SshClientFailed', explain),
    Effect.ensuring(FiberHandle.clear(timer))
  )
  return client
})
