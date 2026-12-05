import { unsupported } from '@tamery/shared/utils/unsupported'
import { sql } from 'kysely'

import { createQuery } from '~/core/runtime/query'

const ORACLE_SCHEMA_PRIVILEGES = [
  'CREATE USER',
  'CREATE ANY TABLE',
  'CREATE ANY INDEX',
  'CREATE ANY SEQUENCE',
  'SELECT ANY SEQUENCE',
  'SELECT ANY TABLE',
]

export const createSchemaQuery = (schema: string) =>
  createQuery({
    query: {
      clickhouse: unsupported('Schemas'),
      duckdb: (db) => db.schema.createSchema(schema).execute(),
      mongodb: unsupported('Schemas'),
      mssql: (db) => db.schema.createSchema(schema).execute(),
      mysql: (db) => db.schema.createSchema(schema).execute(),
      // WARN(engine): NO AUTHENTICATION needs 18c, so a schema-only user is locked with an unknown password; without a default-tablespace quota its tables refuse every row.
      oracle: async (db) => {
        const held = await db
          .selectFrom('SESSION_PRIVS')
          .select('PRIVILEGE as privilege')
          .where('PRIVILEGE', 'in', ORACLE_SCHEMA_PRIVILEGES)
          .execute()
        const missing = ORACLE_SCHEMA_PRIVILEGES.filter(
          (privilege) => !held.some((row) => row.privilege === privilege)
        )
        if (missing.length > 0) {
          throw new Error(
            `A new schema needs these privileges: ${missing.join(', ')}. Connect as a DBA, or ask one to grant them.`
          )
        }
        const { tablespace } = await db
          .selectFrom('DATABASE_PROPERTIES')
          .select('PROPERTY_VALUE as tablespace')
          .where('PROPERTY_NAME', '=', 'DEFAULT_PERMANENT_TABLESPACE')
          .executeTakeFirstOrThrow()
        const password = crypto.randomUUID().replaceAll('-', '').slice(0, 30)
        await sql`CREATE USER ${sql.id(schema)} IDENTIFIED BY ${sql.id(password)} ACCOUNT LOCK QUOTA UNLIMITED ON ${sql.id(tablespace)}`.execute(
          db
        )
      },
      postgres: (db) => db.schema.createSchema(schema).execute(),
      sqlite: unsupported('Schemas'),
    },
  })
