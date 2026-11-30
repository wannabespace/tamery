import { readFileSync } from 'node:fs'
import type { ConnectionOptions } from 'node:tls'

import { constUndefined } from 'effect/Function'

const SSL_MODES = new Set([
  'disable',
  'prefer',
  'require',
  'verify-ca',
  'verify-full',
  'no-verify',
])

const SSL_FLAGS = new Map([
  ['0', false],
  ['1', true],
  ['true', true],
])

const getSsl = (params: URLSearchParams): boolean | ConnectionOptions => {
  const mode = params.get('sslmode')
  if (mode === 'disable') {
    return false
  }
  const files = Object.entries({
    ca: params.get('sslrootcert'),
    cert: params.get('sslcert'),
    key: params.get('sslkey'),
  }).filter((file): file is [string, string] => file[1] !== null)
  if (mode === null && files.length === 0) {
    const flag = params.get('ssl')
    const ssl = flag === null ? false : SSL_FLAGS.get(flag)
    if (ssl === undefined) {
      throw new Error(`Unsupported ssl=${flag} in DATABASE_URL`)
    }
    return ssl
  }
  const ssl: ConnectionOptions = Object.fromEntries(
    files.map(([name, path]) => [name, readFileSync(path, 'utf-8')])
  )
  if (params.get('uselibpqcompat') !== 'true') {
    return mode === 'no-verify' ? { ...ssl, rejectUnauthorized: false } : ssl
  }
  if (
    mode === 'no-verify' ||
    mode === 'prefer' ||
    (mode === 'require' && !ssl.ca)
  ) {
    return { ...ssl, rejectUnauthorized: false }
  }
  if (mode === 'require' || mode === 'verify-ca') {
    if (!ssl.ca) {
      throw new Error('sslmode=verify-ca in DATABASE_URL needs sslrootcert')
    }
    return { ...ssl, checkServerIdentity: constUndefined }
  }
  return ssl
}

// WARN: Reads TLS from DATABASE_URL the way pg (pg-connection-string) does, as the api-migrate job and Better Auth's pool still do: @effect/sql-pg's own parser rejects sslmode=no-verify, which production uses, and ignores the certificate params.
export const getDbConnection = (databaseUrl: string) => {
  const url = URL.parse(databaseUrl)
  if (!url) {
    throw new Error('DATABASE_URL is not a URL')
  }
  const mode = url.searchParams.get('sslmode')
  if (mode !== null && !SSL_MODES.has(mode)) {
    throw new Error(`Unsupported sslmode=${mode} in DATABASE_URL`)
  }
  const ssl = getSsl(url.searchParams)
  url.searchParams.delete('sslmode')
  return { ssl, url: url.href }
}
