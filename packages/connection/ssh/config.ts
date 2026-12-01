import { glob, readFile } from 'node:fs/promises'
import { homedir, userInfo } from 'node:os'
import path from 'node:path'

import { Effect, Redacted } from 'effect'
import type { ConnectConfig } from 'ssh2'

import { localPath } from '../local-path'
import type { SshTunnelError } from './errors'
import { knownHosts } from './known-hosts'
import type { SshTunnel } from './params'
import { DEFAULT_SSH_PORT, SSH_AUTH_ERRORS, tunnelError } from './params'

export const AGENT_UNAVAILABLE =
  'SSH agent not available. Start ssh-agent or pick another method.'

const MAX_INCLUDE_DEPTH = 16
const INCLUDE = /^\s*include[\s=]+(?<patterns>.+)$/iu
const PROXY_KEYWORDS = ['ProxyJump', 'ProxyCommand']

export type Credentials =
  | { agent: string }
  | { password: Redacted.Redacted }
  | {
      passphrase: Redacted.Redacted | undefined
      privateKey: Redacted.Redacted<Buffer | string>
    }

export const toConnectAuth = (credentials: Credentials): ConnectConfig => {
  if ('password' in credentials) {
    return { password: Redacted.value(credentials.password) }
  }
  if ('privateKey' in credentials) {
    return {
      passphrase:
        credentials.passphrase && Redacted.value(credentials.passphrase),
      privateKey: Redacted.value(credentials.privateKey),
    }
  }
  return credentials
}

const expandInclude = Effect.fn(function* expandInclude(
  line: string,
  depth: number
): Effect.fn.Return<string> {
  const patterns = INCLUDE.exec(line)?.groups?.patterns
  if (!patterns) {
    return line
  }
  const matches = yield* Effect.forEach(
    patterns.trim().split(/\s+/u),
    (pattern) =>
      Effect.promise(() =>
        Array.fromAsync(
          glob(path.resolve(homedir(), '.ssh', localPath.expand(pattern)))
        )
      ),
    { concurrency: 'unbounded' }
  )
  const included = yield* Effect.forEach(
    matches.flatMap((files) => files.toSorted()),
    (match) => readConfigFile(match, depth + 1),
    { concurrency: 'unbounded' }
  )
  return included.join('\n')
})

const readConfigFile = Effect.fn(function* readConfigFile(
  file: string,
  depth = 0
): Effect.fn.Return<string> {
  if (depth > MAX_INCLUDE_DEPTH) {
    return ''
  }
  const contents = yield* Effect.tryPromise(() => readFile(file, 'utf-8')).pipe(
    Effect.orElseSucceed(() => '')
  )
  const lines = yield* Effect.forEach(
    contents.split('\n'),
    (line) => expandInclude(line, depth),
    { concurrency: 'unbounded' }
  )
  return lines.join('\n')
})

const getAuth = Effect.fn(function* getAuth(
  tunnel: SshTunnel,
  sshConfig: (key: string) => string | undefined
): Effect.fn.Return<Credentials, SshTunnelError> {
  // WARN(engine): ssh2 tries an empty passphrase rather than report the key as encrypted.
  const passphrase = tunnel.passphrase
    ? Redacted.make(tunnel.passphrase)
    : undefined
  if (tunnel.auth === 'password') {
    if (!tunnel.password) {
      return yield* tunnelError(SSH_AUTH_ERRORS.passwordMissing)
    }
    return { password: Redacted.make(tunnel.password) }
  }
  if (tunnel.auth === 'key') {
    if (!tunnel.privateKey) {
      return yield* tunnelError(SSH_AUTH_ERRORS.privateKeyMissing)
    }
    return { passphrase, privateKey: Redacted.make(tunnel.privateKey) }
  }
  if (tunnel.auth === 'keyPath') {
    const keyPath = tunnel.keyPath || sshConfig('IdentityFile')
    if (!keyPath) {
      return yield* tunnelError(SSH_AUTH_ERRORS.noKeyFile)
    }
    const privateKey = yield* Effect.tryPromise(() =>
      readFile(localPath.expand(keyPath))
    ).pipe(Effect.mapError(() => tunnelError(SSH_AUTH_ERRORS.keyFileMissing)))
    return { passphrase, privateKey: Redacted.make(privateKey) }
  }
  // WARN(engine): Windows' OpenSSH agent sets no SSH_AUTH_SOCK: it always listens on this pipe.
  const agent =
    sshConfig('IdentityAgent') ??
    process.env.SSH_AUTH_SOCK ??
    (process.platform === 'win32'
      ? String.raw`\\.\pipe\openssh-ssh-agent`
      : null)
  if (!agent) {
    return yield* tunnelError(AGENT_UNAVAILABLE)
  }
  return { agent: localPath.expand(agent) }
})

export const getSshConfig = Effect.fn(function* getSshConfig(
  tunnel: SshTunnel
) {
  const { parse } = yield* Effect.promise(() => import('ssh-config'))
  const userConfig = yield* readConfigFile(
    path.join(homedir(), '.ssh', 'config')
  )
  // WARN(engine): OpenSSH keywords are case-insensitive, and `Match exec` runs through spawnSync, which would freeze the desktop database process.
  const computed = parse(userConfig).compute(tunnel.host, {
    ignoreCase: true,
    matchExec: false,
  })
  const sshConfig = (key: string): string | undefined =>
    [computed[key.toLowerCase()]].flat()[0]
  const proxy = PROXY_KEYWORDS.find((keyword) => {
    const value = sshConfig(keyword)
    return value && value.toLowerCase() !== 'none'
  })
  if (proxy) {
    return yield* tunnelError(
      `${proxy} in ~/.ssh/config isn't supported yet. Use an SSH host Tamery can reach directly.`
    )
  }
  const host =
    sshConfig('HostName')?.replaceAll('%h', tunnel.host) ?? tunnel.host
  const port = Number(tunnel.port || sshConfig('Port') || DEFAULT_SSH_PORT)
  return {
    auth: yield* getAuth(tunnel, sshConfig),
    hashKnownHosts: sshConfig('HashKnownHosts')?.toLowerCase() === 'yes',
    host,
    hostKeyName: knownHosts.getName({
      alias: sshConfig('HostKeyAlias'),
      host,
      port,
    }),
    port,
    username: tunnel.user || sshConfig('User') || userInfo().username,
  }
})
