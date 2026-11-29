import { objectEntries } from '../utils'

export enum ConnectionType {
  Postgres = 'postgres',
  MySQL = 'mysql',
  MariaDB = 'mariadb',
  MSSQL = 'mssql',
  ClickHouse = 'clickhouse',
  SQLite = 'sqlite',
  Oracle = 'oracle',
  MongoDB = 'mongodb',
  DuckDB = 'duckdb',
}

// oxlint-disable-next-line tamery/no-comments
/** Never build a query from a `ConnectionType`: every query runs on the dialect it speaks through. */
export enum Dialect {
  Postgres = 'postgres',
  MySQL = 'mysql',
  MSSQL = 'mssql',
  ClickHouse = 'clickhouse',
  SQLite = 'sqlite',
  Oracle = 'oracle',
  MongoDB = 'mongodb',
  DuckDB = 'duckdb',
}

export enum QueryLanguage {
  SQL = 'sql',
  Mongosh = 'mongosh',
}

// oxlint-disable-next-line tamery/no-comments
// `satisfies`, never `: Record<…>`: the annotation widens each value to `QueryLanguage` and collapses `SqlDialect` to every dialect.
export const dialectLanguage = {
  [Dialect.Postgres]: QueryLanguage.SQL,
  [Dialect.MySQL]: QueryLanguage.SQL,
  [Dialect.MSSQL]: QueryLanguage.SQL,
  [Dialect.ClickHouse]: QueryLanguage.SQL,
  [Dialect.SQLite]: QueryLanguage.SQL,
  [Dialect.Oracle]: QueryLanguage.SQL,
  [Dialect.MongoDB]: QueryLanguage.Mongosh,
  [Dialect.DuckDB]: QueryLanguage.SQL,
} satisfies Record<Dialect, QueryLanguage>

export type SqlDialect = {
  [K in Dialect]: (typeof dialectLanguage)[K] extends QueryLanguage.SQL
    ? K
    : never
}[Dialect]

export const isSqlDialect = (dialect: Dialect): dialect is SqlDialect =>
  dialectLanguage[dialect] === QueryLanguage.SQL

const DIALECT_OF_TYPE: Record<ConnectionType, Dialect> = {
  [ConnectionType.ClickHouse]: Dialect.ClickHouse,
  [ConnectionType.DuckDB]: Dialect.DuckDB,
  [ConnectionType.MariaDB]: Dialect.MySQL,
  [ConnectionType.MongoDB]: Dialect.MongoDB,
  [ConnectionType.MSSQL]: Dialect.MSSQL,
  [ConnectionType.MySQL]: Dialect.MySQL,
  [ConnectionType.Oracle]: Dialect.Oracle,
  [ConnectionType.Postgres]: Dialect.Postgres,
  [ConnectionType.SQLite]: Dialect.SQLite,
}

export const getDialect = (type: ConnectionType) => DIALECT_OF_TYPE[type]

export const connectionTypeLabels: Record<ConnectionType, string> = {
  [ConnectionType.ClickHouse]: 'ClickHouse',
  [ConnectionType.DuckDB]: 'DuckDB',
  [ConnectionType.MariaDB]: 'MariaDB',
  [ConnectionType.MongoDB]: 'MongoDB',
  [ConnectionType.MSSQL]: 'Microsoft SQL Server',
  [ConnectionType.MySQL]: 'MySQL',
  [ConnectionType.Oracle]: 'Oracle',
  [ConnectionType.Postgres]: 'PostgreSQL',
  [ConnectionType.SQLite]: 'SQLite',
}

export enum Provider {
  CloudflareD1 = 'cloudflare_d1',
  MongoDBAtlas = 'mongodb_atlas',
  MotherDuck = 'motherduck',
  Turso = 'turso',
}

export const providers: Record<
  Provider,
  { label: string; type: ConnectionType }
> = {
  [Provider.CloudflareD1]: {
    label: 'Cloudflare D1',
    type: ConnectionType.SQLite,
  },
  [Provider.MongoDBAtlas]: {
    label: 'MongoDB Atlas',
    type: ConnectionType.MongoDB,
  },
  [Provider.MotherDuck]: {
    label: 'MotherDuck',
    type: ConnectionType.DuckDB,
  },
  [Provider.Turso]: { label: 'Turso', type: ConnectionType.SQLite },
}

// oxlint-disable-next-line tamery/no-comments
/** A type appears bare and once per provider, so a list of these is keyed by `label`, never by `type`. */
export const engines = Object.values(ConnectionType).flatMap((type) => [
  { label: connectionTypeLabels[type], provider: null, type },
  ...objectEntries(providers)
    .filter(([, provider]) => provider.type === type)
    .map(([provider, { label }]) => ({ label, provider, type })),
])
