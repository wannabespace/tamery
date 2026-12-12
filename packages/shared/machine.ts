import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js'
import { z } from 'zod'

import { PORTS } from './net/ports'

// WARN(contract): Bump it with any change to the machine RPCs an older machine cannot serve.
export const MACHINE_PROTOCOL = 6

/** WARN(contract): The oldest machine the app still runs on; one below `MACHINE_PROTOCOL` only lacks letting teammates in. */
export const MIN_MACHINE_PROTOCOL = 5

/** WARN(security): Not `localhost`: it may resolve to `::1`, where any other process can listen. */
export const MACHINE_URL = `http://127.0.0.1:${PORTS.MACHINE}`

// WARN(security): The machine names its installer, never a command, so no machine picks what the app shows to run.
export const MACHINE_INSTALL_COMMANDS = {
  bun: 'bun add -g tamery',
  npm: 'npm i -g tamery',
  pnpm: 'pnpm add -g tamery',
  powershell: 'irm https://tamery.app/cli/install.ps1 | iex',
  shell: 'curl -fsSL https://tamery.app/cli/install.sh | sh',
  yarn: 'yarn global add tamery',
}

export const MACHINE_PAIR_PATH = '/settings/machines'

export const machineAttestationInput = z.object({
  nonce: z.hex().length(64),
  origin: z.url(),
})

export const machineIdSchema = z.string().brand<'MachineId'>()

export type MachineId = z.infer<typeof machineIdSchema>

/** WARN(contract): Stored rows hold it, so it never changes. */
export const TAMERY_CLOUD = '00000000-0000-0000-0000-000000000000'

export const machineUnconfirmed = z.object({ connectionId: z.string() })

export const machineHostKey = z.object({
  fingerprint: z.string(),
  host: z.string(),
  keyType: z.string(),
})

export type MachineHostKey = z.infer<typeof machineHostKey>

export const ALL_SECRET_FIELDS = 'all'

export const machineNeedsSecrets = z.object({
  connectionId: z.string(),
  fields: z.union([z.array(z.string()), z.literal(ALL_SECRET_FIELDS)]),
})

export type MachineSecretFields = z.infer<typeof machineNeedsSecrets>['fields']

export const machineKey = {
  hash: (secret: string) => bytesToHex(sha256(utf8ToBytes(secret))),
  nonce: () => bytesToHex(randomBytes(32)),
  proof: (hash: string, nonce: string) =>
    bytesToHex(hmac(sha256, utf8ToBytes(hash), utf8ToBytes(nonce))),
}
