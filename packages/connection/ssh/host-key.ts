import { silently } from '@tamery/shared/utils'

import type { HostKeyStatus } from './known-hosts'
import { knownHosts } from './known-hosts'

export type ConfirmHostKey = (prompt: {
  fingerprint: string
  host: string
  keyType: string
}) => Promise<boolean>

// oxlint-disable-next-line tamery/no-comments
// No host or user: ~/.ssh/config resolves them, and these reach the AI diagnosis, which redacts only what the form holds.
export const HOST_KEY_REFUSALS: Record<
  Exclude<HostKeyStatus, 'known'>,
  string
> = {
  changed:
    "The SSH host presented a key that doesn't match known_hosts, so someone may be impersonating it. If its key changed on purpose, remove the old entry from ~/.ssh/known_hosts (or /etc/ssh/ssh_known_hosts) and connect again.",
  revoked: "The SSH host's key is revoked in known_hosts",
  unknown: "The SSH host's key wasn't trusted",
}

const asking = new Map<string, Promise<boolean>>()
// oxlint-disable-next-line tamery/no-comments
// A read-only known_hosts keeps no trusted key, so without this a tunnel reopening mid-query would prompt again.
const trustedThisRun = new Set<string>()

const getId = (name: string, key: Buffer) => `${name} ${key.toString('base64')}`

export const hostKeyTrust = {
  // oxlint-disable-next-line tamery/no-comments
  // Security: a key trusted this run only stands in for a missing entry; a changed or revoked one still refuses it.
  check: (known: string, name: string, key: Buffer): HostKeyStatus => {
    const status = knownHosts.check(known, name, key)
    return status === 'unknown' && trustedThisRun.has(getId(name, key))
      ? 'known'
      : status
  },
  confirm: (
    name: string,
    key: Buffer,
    {
      confirm,
      hashed,
      isLive,
    }: { confirm: ConfirmHostKey; hashed: boolean; isLive: () => boolean }
  ) => {
    const id = getId(name, key)
    const pending = asking.get(id)
    if (pending) {
      return pending
    }
    const trusted = (async () => {
      try {
        const confirmed = await confirm({
          host: name,
          ...knownHosts.describe(key),
        })
        if (confirmed && isLive()) {
          trustedThisRun.add(id)
          await silently(() => knownHosts.trust(name, key, { hashed }))
        }
        return confirmed
      } finally {
        asking.delete(id)
      }
    })()
    asking.set(id, trusted)
    return trusted
  },
}
