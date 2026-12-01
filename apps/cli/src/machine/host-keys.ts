import { log } from '@clack/prompts'
import { connectionParts } from '@tamery/connection/connection-parts'
import type { ConfirmHostKey } from '@tamery/connection/ssh/host-key'
import { HOST_KEY_REFUSALS } from '@tamery/connection/ssh/host-key'
import { tunnelError } from '@tamery/connection/ssh/params'
import type { MachineHostKey } from '@tamery/shared/machine'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { paint } from '../paint'
import { printable } from './printable'

const UNTRUSTED = tunnelError(HOST_KEY_REFUSALS.unknown).message

const getTunnel = (connectionString: string) =>
  JSON.stringify(connectionParts.parse(connectionString).ssh)

const getId = ({ fingerprint, host }: MachineHostKey) =>
  `${host} ${fingerprint}`

const refused = new Map<string, MachineHostKey>()
const trusted = new Set<string>()

export const hostKeys = {
  confirm:
    (connectionString: string): ConfirmHostKey =>
    (hostKey) =>
      Effect.sync(() => {
        if (trusted.delete(getId(hostKey))) {
          return true
        }
        refused.set(getTunnel(connectionString), hostKey)
        log.info(
          `Refused the SSH host ${paint.bold(printable(hostKey.host))} until a browser trusts its key.`
        )
        return false
      }),
  getRefused: (connectionString: string, error: unknown) =>
    toError(error).message === UNTRUSTED
      ? (refused.get(getTunnel(connectionString)) ?? null)
      : null,
  /** WARN(security): Only a key a tunnel presented, so a browser cannot plant trust in one ahead of its host. */
  trust: (hostKey: MachineHostKey) => {
    for (const [tunnel, asked] of refused) {
      if (getId(asked) === getId(hostKey)) {
        refused.delete(tunnel)
        trusted.add(getId(hostKey))
      }
    }
  },
}
