import { Dialect } from '@tamery/shared/enums/connection-type'
import type { Kysely, OnModifyForeignAction } from 'kysely'
import { sql } from 'kysely'

import { suggestedName } from '~/core/catalog/engine-name'
import { identifiers } from '~/core/queries/shared/sql-fragments'

export const CONSTRAINT_KINDS = [
  'unique',
  'primaryKey',
  'foreignKey',
  'check',
] as const

export type ConstraintKind = (typeof CONSTRAINT_KINDS)[number]

export const LISTED_CONSTRAINT_TYPES = [
  'PRIMARY KEY',
  'UNIQUE',
  'FOREIGN KEY',
  'CHECK',
] as const

export const REFERENTIAL_ACTIONS = [
  'NO ACTION',
  'RESTRICT',
  'CASCADE',
  'SET NULL',
  'SET DEFAULT',
] as const

export type ReferentialAction = (typeof REFERENTIAL_ACTIONS)[number]

const foreignActions: Record<ReferentialAction, OnModifyForeignAction> = {
  CASCADE: 'cascade',
  'NO ACTION': 'no action',
  RESTRICT: 'restrict',
  'SET DEFAULT': 'set default',
  'SET NULL': 'set null',
}

// oxlint-disable-next-line tamery/no-comments
// Every engine defaults to NO ACTION, and Oracle rejects it spelled out, so the default is spelled by omission.
export const referentialActionClauses = ({
  onDelete,
  onUpdate,
}: {
  onDelete?: string | null
  onUpdate?: string | null
}) =>
  [
    onDelete && onDelete !== 'NO ACTION' ? ` ON DELETE ${onDelete}` : '',
    onUpdate && onUpdate !== 'NO ACTION' ? ` ON UPDATE ${onUpdate}` : '',
  ].join('')

export interface ConstraintShape {
  columns: string[]
  expression: string
  foreignColumns: string[]
  foreignSchema: string
  foreignTable: string
  kind: ConstraintKind
  name: string
  onDelete: ReferentialAction
  onUpdate: ReferentialAction
}

export interface ConstraintTarget {
  name: string
  schema: string
  table: string
}

export const foreignKeyName = (
  dialect: Dialect,
  table: string,
  column: string,
  taken: Set<string>
) => {
  const base = suggestedName(dialect, [table, column, 'fkey'])
  let name = base
  for (let suffix = 2; taken.has(name); suffix += 1) {
    name = `${base}_${suffix}`
  }
  return name
}

export const addConstraint = (
  // oxlint-disable-next-line ts/no-explicit-any
  db: Kysely<any>,
  { schema, table }: Omit<ConstraintTarget, 'name'>,
  {
    columns,
    expression,
    foreignColumns,
    foreignSchema,
    foreignTable,
    kind,
    name,
    onDelete,
    onUpdate,
  }: ConstraintShape
) => {
  const alter = db.withSchema(schema).schema.alterTable(table)

  return {
    check: () => alter.addCheckConstraint(name, sql.raw(expression)),
    foreignKey: () => {
      const key = alter.addForeignKeyConstraint(
        name,
        columns,
        `${foreignSchema}.${foreignTable}`,
        foreignColumns
      )
      const deleting =
        onDelete === 'NO ACTION' ? key : key.onDelete(foreignActions[onDelete])
      return onUpdate === 'NO ACTION'
        ? deleting
        : deleting.onUpdate(foreignActions[onUpdate])
    },
    primaryKey: () => alter.addPrimaryKeyConstraint(name, columns),
    unique: () => alter.addUniqueConstraint(name, columns),
  }[kind]()
}

export const dropConstraint = (
  // oxlint-disable-next-line ts/no-explicit-any
  db: Kysely<any>,
  { name, schema, table }: ConstraintTarget
) => db.withSchema(schema).schema.alterTable(table).dropConstraint(name)

export const constraintClause = ({
  columns,
  expression,
  foreignColumns,
  foreignSchema,
  foreignTable,
  kind,
  name,
  onDelete,
  onUpdate,
}: ConstraintShape) => {
  if (kind === 'check') {
    return sql`CONSTRAINT ${sql.id(name)} CHECK (${sql.raw(expression)})`
  }

  const keyword = {
    foreignKey: sql`FOREIGN KEY`,
    primaryKey: sql`PRIMARY KEY`,
    unique: sql`UNIQUE`,
  }[kind]
  const constraint = sql`CONSTRAINT ${sql.id(name)} ${keyword} (${identifiers(columns)})`

  if (kind !== 'foreignKey') {
    return constraint
  }

  return sql`${constraint} REFERENCES ${sql.id(foreignSchema, foreignTable)} (${identifiers(foreignColumns)})${sql.raw(referentialActionClauses({ onDelete, onUpdate }))}`
}

export const mysqlDropKey = (kind: ConstraintKind, name: string) =>
  ({
    check: sql`CONSTRAINT ${sql.id(name)}`,
    foreignKey: sql`FOREIGN KEY ${sql.id(name)}`,
    primaryKey: sql`PRIMARY KEY`,
    unique: sql`INDEX ${sql.id(name)}`,
  })[kind]

export const dropConstraintStatement = (
  dialect: Dialect,
  // oxlint-disable-next-line ts/no-explicit-any
  db: Kysely<any>,
  {
    cascade,
    kind,
    ...target
  }: ConstraintTarget & { cascade: boolean; kind: ConstraintKind }
) => {
  if (dialect === Dialect.MySQL) {
    return sql`ALTER TABLE ${sql.id(target.schema, target.table)} DROP ${mysqlDropKey(kind, target.name)}`.compile(
      db
    )
  }

  const drop = dropConstraint(db, target)

  return (
    cascade && dialect === Dialect.Postgres ? drop.cascade() : drop
  ).compile()
}

const QUOTES = new Set(["'", '"', '`'])

const getTableElements = (ddl: string) => {
  const elements: string[] = []
  let start = ddl.indexOf('(') + 1
  let depth = 0
  let quote: string | null = null

  for (let index = start; index < ddl.length; index += 1) {
    const char = ddl[index]

    if (quote) {
      if (char === '\\') {
        index += 1
      } else if (char === quote) {
        quote = null
      }
    } else if (char && QUOTES.has(char)) {
      quote = char
    } else if (char === '(') {
      depth += 1
    } else if (char === ')' && depth > 0) {
      depth -= 1
    } else if ((char === ',' && depth === 0) || char === ')') {
      elements.push(ddl.slice(start, index).trim())
      start = index + 1

      if (char === ')') {
        break
      }
    }
  }

  return elements
}

const clickhouseConstraintRegex =
  /^CONSTRAINT\s+(?<name>`(?:[^`\\]|\\.)*`|\S+)\s+(?<kind>CHECK|ASSUME)\s+(?<expression>[\s\S]+)$/u

export const getClickhouseConstraints = (ddl: string) =>
  getTableElements(ddl).flatMap((element) => {
    const groups = clickhouseConstraintRegex.exec(element)?.groups

    if (!groups?.name || !groups.expression) {
      return []
    }

    return [
      {
        assume: groups.kind === 'ASSUME',
        expression: groups.expression,
        name: groups.name
          .replaceAll(/^`|`$/gu, '')
          .replaceAll(/\\(?<char>.)/gu, '$<char>'),
      },
    ]
  })
