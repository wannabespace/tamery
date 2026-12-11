import { Buffer } from 'node:buffer'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import path from 'node:path'

import { machineKey } from '@tamery/shared/machine'
import { Schema } from 'effect'

import { configFiles } from '../config-files'

const decodeBrowserFile = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      /** WARN(security): Agents apart from queries, allowed at this computer; a pairing from before it has none. */
      agents: Schema.optionalKey(Schema.Boolean),
      hash: Schema.String,
      label: Schema.String,
    })
  )
)

const BEARER_PREFIX = 'Bearer '

const getFile = (browserId: string) =>
  path.join(configFiles.browsers, `${browserId}.json`)

/** WARN(race): Read on every call, so `tamery machine unpair-all` and `tamery logout` reach a machine already running. */
const readBrowsers = () =>
  configFiles.readAll(configFiles.browsers, decodeBrowserFile)

export const pairings = {
  /** WARN(security): Call only after an approval (`approvals`). */
  add: (label: string, agents: boolean) => {
    const secret = randomBytes(32).toString('base64url')
    const browserId = randomUUID()
    configFiles.write(
      getFile(browserId),
      JSON.stringify({ agents, hash: machineKey.hash(secret), label })
    )
    return { browserId, secret }
  },
  /** WARN(security): Call with `true` only after an approval at this computer. */
  setAgents: (browserId: string, agents: boolean) => {
    const browser = pairings.find(browserId)
    if (browser) {
      const { hash, label } = browser
      configFiles.write(
        getFile(browserId),
        JSON.stringify({ agents, hash, label })
      )
    }
  },
  authenticate: (authorization: string | null) => {
    if (!authorization?.startsWith(BEARER_PREFIX)) {
      return null
    }
    const hash = machineKey.hash(authorization.slice(BEARER_PREFIX.length))
    return (
      readBrowsers().find(
        (browser) =>
          browser.hash.length === hash.length &&
          timingSafeEqual(Buffer.from(browser.hash), Buffer.from(hash))
      )?.id ?? null
    )
  },
  find: (browserId: string) =>
    readBrowsers().find((browser) => browser.id === browserId) ?? null,
  labels: () => readBrowsers().map((browser) => browser.label),
  remove: (browserId: string) => configFiles.remove(getFile(browserId)),
  reset: () => configFiles.remove(configFiles.browsers),
}
