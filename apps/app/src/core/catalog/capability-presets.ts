import type {
  ConstraintKind,
  ReferentialAction,
} from '~/core/queries/constraints/shape'
import type { PolicyCommand } from '~/core/queries/policies/shape'
import type { InlineEnum } from '~/core/queries/shared/inline-enum'
import type { RelationKind } from '~/core/queries/tables/list'
import type {
  TriggerEvent,
  TriggerOrientation,
  TriggerTiming,
} from '~/core/queries/triggers/shape'
import { TRIGGER_EVENTS } from '~/core/queries/triggers/shape'

import type { DefinitionsSection } from './sections'

export interface SectionCapabilities {
  create?: boolean
  drop?: boolean
  edit?: boolean
}

interface FunctionCapabilities {
  argumentPlaceholder: string
  behaviors: readonly string[]
  languages: readonly string[]
  schemaBinding: boolean
  securityDefiner: boolean
}

interface IndexCapabilities {
  // oxlint-disable-next-line tamery/no-comments
  // The method the engine builds unless told otherwise; the list names only the others.
  plainTypes: readonly string[]
  rename: boolean
  skipTypes: readonly string[]
}

interface PolicyCapabilities {
  alterInPlace: boolean
  commands: readonly PolicyCommand[]
  everyone: string
  predicates: boolean
}

interface TriggerCapabilities {
  body: boolean
  events: readonly TriggerEvent[]
  insteadOfTargets: readonly RelationKind[]
  multipleEvents: boolean
  orientations: readonly TriggerOrientation[]
  timings: readonly TriggerTiming[]
  toggle: boolean
}

export interface ArrayType {
  close: string
  open: string
}

export interface ColumnTypeCapabilities {
  array: ArrayType | null
  // oxlint-disable-next-line tamery/no-comments
  // Matched against the type label, which drops ClickHouse's Nullable and LowCardinality wrappers.
  boolean: RegExp | null
  // oxlint-disable-next-line tamery/no-comments
  // The driver hands these values over as bytes; Postgres reads `bytea` as text, so it matches none.
  bytes: RegExp | null
  dateKeywords: RegExp | null
  // oxlint-disable-next-line tamery/no-comments
  // Named like a date but hold a time of day too (Oracle's DATE), so they edit as a datetime.
  datesWithTime: RegExp | null
  enum: InlineEnum | null
  id: string
  // oxlint-disable-next-line tamery/no-comments
  // ORDER BY, GROUP BY or COUNT(DISTINCT) reject these; Distinct Values also skips `bytes`.
  incomparable: RegExp | null
  // oxlint-disable-next-line tamery/no-comments
  // Sortable, but `col = value` misses the value they read back as, so row identity and Distinct Values leave them out.
  inexact: RegExp | null
  // oxlint-disable-next-line tamery/no-comments
  // Edited as JSON text; ClickHouse reads its composite types back as JSON too.
  json: RegExp
  // oxlint-disable-next-line tamery/no-comments
  // ClickHouse refuses Nullable() around these, so Allow NULL is off and locked for them.
  neverNullable: RegExp | null
  options: readonly string[]
  uuid: RegExp | null
  xml: RegExp | null
  zoned: RegExp | null
}

export interface ObjectNames {
  column: string
  row: string
  table: string
}

export const SQL_NAMES: ObjectNames = {
  column: 'column',
  row: 'row',
  table: 'table',
}

// oxlint-disable-next-line tamery/no-comments
/**
 * A yes/no capability, listed in `flags` only by the engines that have it:
 * - `copyDatabase` — desktop only: the copy runs the engine's own dump tool.
 * - `declaredColumns` — columns are declared, not sampled from documents, so they can be added, edited and dropped.
 * - `replacesInPlace` — a routine or trigger save overwrites the object instead of dropping it first.
 * - `retypeKeyColumns` — a primary key column's type and nullability; SQL Server and ClickHouse refuse the ALTER.
 * - `setDefault` — `UPDATE … SET column = DEFAULT`; ClickHouse's ALTER UPDATE takes expressions only.
 * - `uniqueKeys` — a write by key reaches exactly the rows the user picked; off where the key repeats (ClickHouse's sorting key).
 */
export type CapabilityFlag =
  | 'alterColumns'
  | 'cascade'
  | 'comments'
  | 'copyDatabase'
  | 'ddlRollback'
  | 'declaredColumns'
  | 'documentIndexes'
  | 'explain'
  | 'indexStats'
  | 'foreignKeyOnUpdate'
  | 'ilike'
  | 'materializedViews'
  | 'renameColumns'
  | 'renameConstraints'
  | 'renameSchema'
  | 'renameViews'
  | 'replacesInPlace'
  | 'retypeKeyColumns'
  | 'rowLevelSecurity'
  | 'schemas'
  | 'setDefault'
  | 'uniqueKeys'

export const LOGIN_SCHEMA = null

export interface ConnectionCapabilities {
  columnTypes: ColumnTypeCapabilities
  constraintKinds: readonly ConstraintKind[]
  defaultSchema: string | typeof LOGIN_SCHEMA
  fixedConstraintNames: Partial<Record<ConstraintKind, string>>
  flags: readonly CapabilityFlag[]
  functions: FunctionCapabilities
  indexes: IndexCapabilities
  names: ObjectNames
  policies: PolicyCapabilities
  referentialActions: readonly ReferentialAction[]
  sections: Record<DefinitionsSection, SectionCapabilities | false>
  systemSchemas: readonly string[]
  triggers: TriggerCapabilities
}

export const ROW_EVENTS = TRIGGER_EVENTS.filter((event) => event !== 'TRUNCATE')

export const readOnly: SectionCapabilities = {}
export const full: SectionCapabilities = {
  create: true,
  drop: true,
  edit: true,
}

export const noFunctions: FunctionCapabilities = {
  argumentPlaceholder: '',
  behaviors: [],
  languages: [],
  schemaBinding: false,
  securityDefiner: false,
}
export const noPolicies: PolicyCapabilities = {
  alterInPlace: false,
  commands: [],
  everyone: '',
  predicates: false,
}
export const noTriggers: TriggerCapabilities = {
  body: false,
  events: [],
  insteadOfTargets: [],
  multipleEvents: false,
  orientations: [],
  timings: [],
  toggle: false,
}

export const JSON_COLUMN_TYPE = /^json$/iu
