import { sql } from 'kysely'

import type { CatalogFunctions } from '~/core/runtime/dialects/duckdb/schema'

export const duckdbCatalog = <Name extends keyof CatalogFunctions>(
  name: Name
) => sql<CatalogFunctions[Name]>`${sql.raw(name)}()`

/** WARN(engine): A file's database is named after the file: compare against this, not the resource. */
export const currentDatabase = sql<string>`current_database()`
