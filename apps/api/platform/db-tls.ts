import { parseIntoClientConfig } from 'pg-connection-string'

// WARN: TLS comes from pg's own parser, as for @tamery/db's pool: @effect/sql-pg rejects sslmode=no-verify (production's) and ignores the certificate params, so sslmode leaves its URL.
export const getDbConnection = (databaseUrl: string) => {
  const url = new URL(databaseUrl)
  url.searchParams.delete('sslmode')
  return { ssl: parseIntoClientConfig(databaseUrl).ssl, url: url.href }
}
