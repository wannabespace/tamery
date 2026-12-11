import { Buffer } from 'node:buffer'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import path from 'node:path'

import { machineKey } from '@tamery/shared/machine'
import { Schema } from 'effect'

import { configFiles } from '../config-files'

const Teammate = Schema.Struct({ id: Schema.String, label: Schema.String })

const decodeBrowserFile = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      hash: Schema.String,
      label: Schema.String,
      teammate: Schema.optionalKey(Schema.NullOr(Teammate)),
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
  add: (label: string, teammate: typeof Teammate.Type | null) => {
    const secret = randomBytes(32).toString('base64url')
    const browserId = randomUUID()
    configFiles.write(
      getFile(browserId),
      JSON.stringify({ hash: machineKey.hash(secret), label, teammate })
    )
    return { browserId, secret }
  },
  authenticate: (authorization: string | null) => {
    if (!authorization?.startsWith(BEARER_PREFIX)) {
      return null
    }
    const hash = machineKey.hash(authorization.slice(BEARER_PREFIX.length))
    const browser = readBrowsers().find(
      (paired) =>
        paired.hash.length === hash.length &&
        timingSafeEqual(Buffer.from(paired.hash), Buffer.from(hash))
    )
    return browser
      ? { id: browser.id, teammate: browser.teammate ?? null }
      : null
  },
  find: (browserId: string) =>
    readBrowsers().find((browser) => browser.id === browserId) ?? null,
  teammates: () =>
    readBrowsers().flatMap(({ id, teammate }) =>
      teammate ? [{ browserId: id, ...teammate }] : []
    ),
  labels: () =>
    readBrowsers().flatMap(({ label, teammate }) => (teammate ? [] : [label])),
  remove: (browserId: string) => configFiles.remove(getFile(browserId)),
  reset: () => configFiles.remove(configFiles.browsers),
}
