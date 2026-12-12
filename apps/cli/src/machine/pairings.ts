import { Buffer } from 'node:buffer'
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { machineKey } from '@tamery/shared/machine'
import { Schema, SchemaTransformation } from 'effect'

import { configFiles } from '../config-files'
import { toLabel } from './printable'

const Label = Schema.String.pipe(
  Schema.decodeTo(
    Schema.String,
    SchemaTransformation.transform({
      decode: toLabel,
      encode: (label) => label,
    })
  )
)

const Teammate = Schema.Struct({ id: Schema.String, label: Label })

const decodeBrowserFile = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      /** WARN(security): Agents apart from queries, allowed at this computer; a pairing from before it has none. */
      agents: Schema.optionalKey(Schema.Boolean),
      hash: Schema.String,
      label: Label,
      teammate: Schema.optionalKey(Schema.NullOr(Teammate)),
    })
  )
)

const decodeRemovedFile = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ label: Label, userId: Schema.String }))
)

const BEARER_PREFIX = 'Bearer '

/** WARN(contract): Plain files under `dir`, so desktop main manages its machine's teammates in that machine's folder, never the CLI's. */
export const teammatesIn = (dir: string) => {
  const browsers = path.join(dir, path.basename(configFiles.browsers))
  const removed = path.join(dir, path.basename(configFiles.removedTeammates))
  const getRemovedFile = (userId: string) =>
    path.join(
      removed,
      `${createHash('sha256').update(userId).digest('hex')}.json`
    )
  /** WARN(race): Read on every call, so `tamery machine unpair-all` and `tamery logout` reach a machine already running. */
  const readBrowsers = () => configFiles.readAll(browsers, decodeBrowserFile)
  const isRemoved = (userId: string) => fs.existsSync(getRemovedFile(userId))
  return {
    allowTeammate: (userId: string) =>
      fs.rmSync(getRemovedFile(userId), { force: true }),
    getFile: (browserId: string) => path.join(browsers, `${browserId}.json`),
    isRemoved,
    readBrowsers,
    removedTeammates: () =>
      configFiles
        .readAll(removed, decodeRemovedFile)
        .map(({ label, userId }) => ({ id: userId, label })),
    /** WARN(security): Kept apart from the pairings, as Tamery would otherwise vouch a removed teammate straight back in. */
    removeTeammate: ({ id, label }: typeof Teammate.Type) => {
      fs.mkdirSync(removed, { mode: 0o700, recursive: true })
      fs.writeFileSync(
        getRemovedFile(id),
        JSON.stringify({ label: toLabel(label), userId: id }),
        { mode: 0o600 }
      )
      for (const browser of readBrowsers()) {
        if (browser.teammate?.id === id) {
          fs.rmSync(path.join(browsers, `${browser.id}.json`), { force: true })
        }
      }
    },
    resetTeammates: () => fs.rmSync(removed, { force: true, recursive: true }),
    teammates: () =>
      readBrowsers().flatMap(({ id, teammate }) =>
        teammate ? [{ browserId: id, ...teammate }] : []
      ),
  }
}

const { getFile, readBrowsers, ...teammates } = teammatesIn(configFiles.dir)

const write = (
  label: string,
  teammate: typeof Teammate.Type | null,
  agents: boolean
) => {
  const secret = randomBytes(32).toString('base64url')
  const browserId = randomUUID()
  configFiles.write(
    getFile(browserId),
    JSON.stringify({ agents, hash: machineKey.hash(secret), label, teammate })
  )
  return { browserId, secret }
}

export const pairings = {
  ...teammates,
  /** WARN(security): Call only after an approval (`approvals`). */
  add: (label: string, agents: boolean) => write(label, null, agents),
  /** WARN(race): One pairing per teammate, and none once removed: checked again after writing, as `removeTeammate` runs in another process. */
  addTeammate: (teammate: typeof Teammate.Type) => {
    if (teammates.isRemoved(teammate.id)) {
      return null
    }
    const earlier = readBrowsers().filter(
      (browser) => browser.teammate?.id === teammate.id
    )
    const added = write(teammate.label, teammate, false)
    for (const browser of earlier) {
      configFiles.remove(getFile(browser.id))
    }
    if (teammates.isRemoved(teammate.id)) {
      configFiles.remove(getFile(added.browserId))
      return null
    }
    return added
  },
  /** WARN(security): Call with `true` only after an approval at this computer. */
  setAgents: (browserId: string, agents: boolean) => {
    const browser = pairings.find(browserId)
    if (browser) {
      const { hash, label, teammate } = browser
      configFiles.write(
        getFile(browserId),
        JSON.stringify({ agents, hash, label, teammate })
      )
    }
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
    const teammate = browser?.teammate ?? null
    return browser && !(teammate && teammates.isRemoved(teammate.id))
      ? { id: browser.id, teammate }
      : null
  },
  find: (browserId: string) =>
    readBrowsers().find((browser) => browser.id === browserId) ?? null,
  labels: () =>
    readBrowsers().flatMap(({ label, teammate }) => (teammate ? [] : [label])),
  remove: (browserId: string) => configFiles.remove(getFile(browserId)),
  reset: () => configFiles.remove(configFiles.browsers),
}
