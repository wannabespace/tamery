import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SafeURL } from '@tamery/shared/safe-url'
import { objectEntries } from '@tamery/shared/utils'

import { databaseFile } from './database-file'
import { getMotherduckHost } from './motherduck-host'
import { readConnectionString } from './parse-connection-string'
import type { SshTunnel } from './ssh/params'
import { deleteSshParams, setSshParams, getSshTunnel } from './ssh/params'

export interface ConnectionParts {
  database: string
  host: string
  https: boolean | typeof HTTPS_FROM_PORT
  options: string
  // oxlint-disable-next-line tamery/no-comments
  // Also holds libSQL, D1 and MotherDuck tokens: every secret path treats this field as the password.
  password: string
  port: string
  provider: Provider | null
  ssh: SshTunnel | null
  type: ConnectionType | null
  user: string
}

export const HTTPS_FROM_PORT = null

export const DEFAULT_PORTS: Record<ConnectionType, number | null> = {
  [ConnectionType.ClickHouse]: 8123,
  [ConnectionType.DuckDB]: null,
  [ConnectionType.MariaDB]: 3306,
  [ConnectionType.MongoDB]: 27_017,
  [ConnectionType.MSSQL]: 1433,
  [ConnectionType.MySQL]: 3306,
  [ConnectionType.Oracle]: 1521,
  [ConnectionType.Postgres]: 5432,
  [ConnectionType.SQLite]: null,
}

export const TYPE_OF_DEFAULT_PORT: Record<string, ConnectionType> =
  Object.fromEntries(
    objectEntries(DEFAULT_PORTS)
      .filter(([type, port]) => type !== ConnectionType.MariaDB && port)
      .map(([type, port]) => [port, type])
  )

export const HTTPS_PORT = '443'
export const CLICKHOUSE_HTTPS_PORT = '8443'

export const CLICKHOUSE_HTTP_PORT_OF_NATIVE: Record<string, string> = {
  9000: String(DEFAULT_PORTS[ConnectionType.ClickHouse]),
  9440: CLICKHOUSE_HTTPS_PORT,
}

export const MOTHERDUCK_DEFAULT_DATABASE = 'my_db'
const MOTHERDUCK_PORT = '5432'
const MOTHERDUCK_TOKEN_PARAM = 'motherduck_token'

const getPort = ({
  https,
  port,
  provider,
  type,
}: Partial<Pick<ConnectionParts, 'https' | 'port' | 'provider' | 'type'>>) => {
  // oxlint-disable-next-line tamery/no-comments
  // The driver refuses a port beside SRV.
  if (provider === Provider.MongoDBAtlas) {
    return ''
  }
  if (provider === Provider.MotherDuck) {
    return MOTHERDUCK_PORT
  }
  if (port) {
    return port
  }
  if (https && type === ConnectionType.ClickHouse) {
    return HTTPS_PORT
  }
  return String((type && DEFAULT_PORTS[type]) ?? '')
}

const TYPE_OF_NAME: Record<string, ConnectionType> = {
  ch: ConnectionType.ClickHouse,
  clickhouse: ConnectionType.ClickHouse,
  cockroachdb: ConnectionType.Postgres,
  d1: ConnectionType.SQLite,
  duckdb: ConnectionType.DuckDB,
  http: ConnectionType.ClickHouse,
  https: ConnectionType.ClickHouse,
  libsql: ConnectionType.SQLite,
  mariadb: ConnectionType.MariaDB,
  md: ConnectionType.DuckDB,
  'microsoft sql server': ConnectionType.MSSQL,
  mongo: ConnectionType.MongoDB,
  mongodb: ConnectionType.MongoDB,
  motherduck: ConnectionType.DuckDB,
  mssql: ConnectionType.MSSQL,
  mysql: ConnectionType.MySQL,
  mysql2: ConnectionType.MySQL,
  oracle: ConnectionType.Oracle,
  oracledb: ConnectionType.Oracle,
  pg: ConnectionType.Postgres,
  pgsql: ConnectionType.Postgres,
  postgres: ConnectionType.Postgres,
  postgresql: ConnectionType.Postgres,
  sqlite: ConnectionType.SQLite,
  sqlite3: ConnectionType.SQLite,
  sqlserver: ConnectionType.MSSQL,
  sqlsrv: ConnectionType.MSSQL,
  tedious: ConnectionType.MSSQL,
  trilogy: ConnectionType.MySQL,
}

export const getConnectionType = (name: string): ConnectionType | null =>
  TYPE_OF_NAME[name.toLowerCase().replace(/\+.*$/u, '')] ?? null

// oxlint-disable-next-line tamery/no-comments
// Public host for the cloud proxy's guard; the executor sends the token here whatever the string says.
export const D1_HOST = 'api.cloudflare.com'

const PROVIDER_OF_SCHEME: Partial<Record<string, Provider>> = {
  d1: Provider.CloudflareD1,
  libsql: Provider.Turso,
  md: Provider.MotherDuck,
  'mongodb+srv': Provider.MongoDBAtlas,
  motherduck: Provider.MotherDuck,
}

export const getProviderOfScheme = (scheme: string) =>
  PROVIDER_OF_SCHEME[scheme] ?? null

const withCredentials = (
  base: string,
  { options, password, user }: ConnectionParts
) => {
  const url = new SafeURL(base)
  url.username = encodeURIComponent(user)
  url.password = encodeURIComponent(password)
  url.search = options
  return url
}

const PROVIDER_FORMATS: Record<Provider, (parts: ConnectionParts) => string> = {
  [Provider.CloudflareD1]: (parts) =>
    withCredentials(
      `d1://${D1_HOST}/${encodeURIComponent(parts.database)}`,
      parts
    ).toString(),
  [Provider.MongoDBAtlas]: (parts) =>
    withCredentials(
      `mongodb+srv://${parts.host}/${encodeURIComponent(parts.database)}`,
      parts
    ).toString(),
  [Provider.MotherDuck]: (parts) =>
    withCredentials(
      `motherduck://${parts.host || getMotherduckHost(parts.password)}/${encodeURIComponent(parts.database)}`,
      parts
    ).toString(),
  [Provider.Turso]: (parts) =>
    withCredentials(
      `libsql://${parts.host}${parts.port ? `:${parts.port}` : ''}`,
      parts
    ).toString(),
}

const formatFile = (
  type: ConnectionType.DuckDB | ConnectionType.SQLite,
  parts: ConnectionParts
) =>
  parts.host || !parts.database
    ? ''
    : databaseFile.connectionString(type, parts.database)

const format = (
  parts: ConnectionParts,
  missingSecrets: readonly string[] = []
): string => {
  if (parts.provider) {
    return PROVIDER_FORMATS[parts.provider](parts)
  }
  if (
    parts.type === ConnectionType.DuckDB ||
    parts.type === ConnectionType.SQLite
  ) {
    return formatFile(parts.type, parts)
  }
  if (!parts.type || !parts.host) {
    return ''
  }

  const port = getPort(parts)
  let scheme: string =
    parts.type === ConnectionType.MSSQL ? 'sqlserver' : parts.type
  if (parts.type === ConnectionType.ClickHouse) {
    const https =
      parts.https ?? port !== String(DEFAULT_PORTS[ConnectionType.ClickHouse])
    scheme = https ? 'https' : 'http'
  }
  const host =
    parts.host.includes(':') && !parts.host.startsWith('[')
      ? `[${parts.host}]`
      : parts.host
  const url = withCredentials(
    `${scheme}://${host}:${port}/${encodeURIComponent(parts.database)}`,
    parts
  )
  if (parts.ssh?.host) {
    setSshParams(url.searchParams, parts.ssh, missingSecrets)
  }
  return url.toString()
}

const HTTPS_OF_SCHEME: Record<string, boolean> = { http: false, https: true }

const TOKEN_PARAMS: Partial<Record<string, string>> = {
  [ConnectionType.DuckDB]: MOTHERDUCK_TOKEN_PARAM,
  [ConnectionType.SQLite]: 'authtoken',
}

const parse = (connectionString: string): ConnectionParts => {
  const { scheme, searchParams, ...parts } =
    readConnectionString(connectionString)
  const ssh = getSshTunnel(searchParams)
  deleteSshParams(searchParams)
  const type = getConnectionType(scheme)
  const tokenParam = TOKEN_PARAMS[type ?? '']
  if (tokenParam && parts.host) {
    parts.password = searchParams.get(tokenParam) ?? parts.password
    searchParams.delete(tokenParam)
  } else if (tokenParam) {
    parts.database = databaseFile.path(connectionString)
  }

  return {
    ...parts,
    https: HTTPS_OF_SCHEME[scheme] ?? HTTPS_FROM_PORT,
    options: searchParams.toString(),
    provider: parts.host ? getProviderOfScheme(scheme) : null,
    ssh,
    type,
  }
}

export const connectionParts = { format, parse, port: getPort }
