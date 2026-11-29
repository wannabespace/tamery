import { COMMON_FUNCTIONS, COMMON_KEYWORDS, COMMON_TYPES } from './vocabulary'

export type NameCase = 'lower' | 'upper'

export const CASE_INSENSITIVE = null

export interface DialectSpec {
  alternativeQuotes: boolean
  identifierQuotes: readonly string[]
  dollarQuotes: boolean
  backslashEscapes: boolean
  blockEndQualifiers: readonly string[]
  hashComments: boolean
  spacedDashComments: boolean
  nonAsciiNames: boolean
  nameCase: NameCase | typeof CASE_INSENSITIVE
  atVariables: boolean
  goBatches: boolean
  plsqlUnits: boolean
  separatorFreeStatements: boolean
  transactions: boolean
  functions: ReadonlySet<string>
  keywords: ReadonlySet<string>
  types: ReadonlySet<string>
}

export const spec = (
  overrides: Partial<Omit<DialectSpec, 'functions' | 'keywords' | 'types'>> & {
    functions?: string[]
    keywords?: string[]
    types?: string[]
  }
): DialectSpec => ({
  alternativeQuotes: false,
  atVariables: false,
  backslashEscapes: false,
  blockEndQualifiers: [],
  dollarQuotes: false,
  goBatches: false,
  hashComments: false,
  identifierQuotes: ['"'],
  nameCase: CASE_INSENSITIVE,
  nonAsciiNames: false,
  plsqlUnits: false,
  separatorFreeStatements: false,
  spacedDashComments: false,
  transactions: true,
  ...overrides,
  functions: new Set([...COMMON_FUNCTIONS, ...(overrides.functions ?? [])]),
  keywords: new Set([...COMMON_KEYWORDS, ...(overrides.keywords ?? [])]),
  types: new Set([...COMMON_TYPES, ...(overrides.types ?? [])]),
})
