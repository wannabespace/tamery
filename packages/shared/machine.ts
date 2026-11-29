import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js'
import { type } from 'arktype'

import { PORTS } from './ports'

// WARN: Bump only for a change an older machine cannot serve; raising `MIN` cuts off machines that still run queries.
export const MACHINE_PROTOCOL = 4
export const MIN_MACHINE_PROTOCOL = 3
export const LOCAL_SKILLS_PROTOCOL = 4

/** WARN: Not `localhost`: it may resolve to `::1`, where any other process can listen. */
export const MACHINE_URL = `http://127.0.0.1:${PORTS.MACHINE}`

// WARN: The machine names its installer, never a command, so no machine picks what the app shows to run.
export const MACHINE_INSTALL_COMMANDS = {
  bun: 'bun add -g tamery',
  npm: 'npm i -g tamery',
  pnpm: 'pnpm add -g tamery',
  powershell: 'irm https://tamery.app/cli/install.ps1 | iex',
  shell: 'curl -fsSL https://tamery.app/cli/install.sh | sh',
  yarn: 'yarn global add tamery',
}

export const MACHINE_PAIR_PATH = '/settings/machines'

export const machineAttestationInput = type({
  nonce: 'string.hex == 64',
  origin: 'string.url',
})

export type MachineId = string & { readonly __brand: 'MachineId' }

export const machineIdSchema = type('string').as<MachineId>()

/** WARN: Stored rows hold it, so it never changes. */
export const TAMERY_CLOUD = '00000000-0000-0000-0000-000000000000'

export const machineUnconfirmed = type({ connectionId: 'string' })

export const machineHostKey = type({
  fingerprint: 'string',
  host: 'string',
  keyType: 'string',
})

export const ALL_SECRET_FIELDS = 'all'

export const machineNeedsSecrets = type({
  connectionId: 'string',
  fields: type('string[]').or(type.unit(ALL_SECRET_FIELDS)),
})

export const machineKey = {
  hash: (secret: string) => bytesToHex(sha256(utf8ToBytes(secret))),
  nonce: () => bytesToHex(randomBytes(32)),
  proof: (hash: string, nonce: string) =>
    bytesToHex(hmac(sha256, utf8ToBytes(hash), utf8ToBytes(nonce))),
}
