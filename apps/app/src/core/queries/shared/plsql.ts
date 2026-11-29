import { Dialect } from '@tamery/shared/enums/connection-type'
import { dialects, tokenize } from '@tamery/sql'
import type { Kysely, RawBuilder } from 'kysely'
import { sql } from 'kysely'

import type { Database as OracleDatabase } from '~/core/runtime/dialects/oracle/schema'

interface PlsqlUnit {
  name: string
  schema: string
  type: 'FUNCTION' | 'PROCEDURE' | 'TRIGGER'
}

// oxlint-disable-next-line tamery/no-comments
// ALL_SOURCE keeps a unit from its kind keyword on; a routine's schema is blanked out, a trigger's kept.
export const plsqlHeader = (source: string) => {
  const tokens = tokenize(source, dialects[Dialect.Oracle]).tokens.filter(
    (token) => token.kind !== 'comment'
  )

  return { name: tokens[2]?.text === '.' ? 3 : 1, tokens }
}

const definition = async (
  db: Kysely<OracleDatabase>,
  { name, schema, type }: PlsqlUnit
) => {
  const lines = await db
    .selectFrom('ALL_SOURCE')
    .select('TEXT as text')
    .where('OWNER', '=', schema)
    .where('NAME', '=', name)
    .where('TYPE', '=', type)
    .orderBy('LINE')
    .execute()
  const source = lines.map((line) => line.text ?? '').join('')
  const header = plsqlHeader(source)
  const nameToken = header.tokens[header.name]

  // oxlint-disable-next-line tamery/no-comments
  // Replaying the bare text would land in the session's schema.
  return nameToken
    ? `CREATE OR REPLACE ${type} "${schema}"."${name}"${source.slice(nameToken.end)}`
    : null
}

const dropUnit = ({ name, schema, type }: PlsqlUnit) =>
  sql`DROP ${sql.raw(type)} ${sql.id(schema, name)}`

const lineCount = (text: string) => text.split('\n').length

export const plsqlUnit = {
  definition,
  // oxlint-disable-next-line tamery/no-comments
  // Oracle commits each DDL, and a unit that fails to compile is still created (INVALID) over the one it replaced, so only the original's saved source brings it back.
  save: async (
    db: Kysely<OracleDatabase>,
    {
      body,
      create,
      original,
      restored,
      unit,
    }: {
      // oxlint-disable-next-line tamery/no-comments
      /** The Body the form shows, which `create` ends with. */
      body: string
      create: (replace: boolean) => RawBuilder<unknown>
      original: PlsqlUnit | null
      // oxlint-disable-next-line tamery/no-comments
      /** Redoes what a replayed original's source does not carry (a trigger's DISABLE). */
      restored?: RawBuilder<unknown>
      unit: PlsqlUnit
    }
  ) => {
    const source = original && (await definition(db, original))

    if (original && !source) {
      throw new Error(
        `Cannot read the source of ${original.name}, so a failed save could not restore it.`
      )
    }
    const inPlace = original?.name === unit.name && original.type === unit.type
    const restore = async () => {
      if (source) {
        await sql.raw(source).execute(db)
        await restored?.execute(db)
      }
    }

    if (original && !inPlace) {
      await dropUnit(original).execute(db)
    }
    const statement = create(inPlace).compile(db)
    try {
      await db.executeQuery(statement)
    } catch (error) {
      if (!inPlace) {
        await restore()
      }
      throw error
    }
    // oxlint-disable-next-line tamery/no-comments
    // ALL_ERRORS counts a trigger's lines from its PL/SQL block, a routine's from its header.
    const headerLines =
      unit.type === 'TRIGGER' ? 0 : lineCount(statement.sql) - lineCount(body)
    const errors = await db
      .selectFrom('ALL_ERRORS')
      .select(['LINE as line', 'TEXT as text'])
      .where('OWNER', '=', unit.schema)
      .where('NAME', '=', unit.name)
      .where('TYPE', '=', unit.type)
      .where('ATTRIBUTE', '=', 'ERROR')
      .orderBy('SEQUENCE')
      .execute()

    if (errors.length > 0) {
      // oxlint-disable-next-line tamery/no-comments
      // Left in place, a broken unit makes the next save fail as a duplicate name, and an invalid trigger fails every write to its table.
      if (!inPlace) {
        await dropUnit(unit).execute(db)
      }
      await restore()
      throw new Error(
        errors
          .map(({ line, text }) =>
            line > headerLines ? `Line ${line - headerLines}: ${text}` : text
          )
          .join('\n')
      )
    }
  },
}
