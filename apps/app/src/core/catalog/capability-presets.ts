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

export const arrayTypes = {
  join: (arrayType: ArrayType | null, array: boolean, element: string) =>
    arrayType && array && element
      ? `${arrayType.open}${element}${arrayType.close}`
      : element,
  split: (arrayType: ArrayType | null, type: string) => {
    const array =
      !!arrayType &&
      type.length > arrayType.open.length + arrayType.close.length &&
      type.startsWith(arrayType.open) &&
      type.endsWith(arrayType.close)
    return {
      array,
      element: array
        ? type.slice(arrayType.open.length, -arrayType.close.length)
        : type,
    }
  },
}

export interface ColumnTypeCapabilities {
  array: ArrayType | null
  boolean: RegExp | null
  // WARN(contract): Only types the driver returns as bytes; Postgres reads `bytea` as text.
  bytes: RegExp | null
  dateKeywords: RegExp | null
  datesWithTime: RegExp | null
  enum: InlineEnum | null
  id: string
  incomparable: RegExp | null
  inexact: RegExp | null
  json: RegExp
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
  | 'mobile'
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
