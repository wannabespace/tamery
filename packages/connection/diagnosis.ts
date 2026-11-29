import type {
  ConnectionType,
  Dialect,
  Provider,
} from '@tamery/shared/enums/connection-type'

import type { ConnectionParts } from './connection-parts'
import type { DialectErrorCodes, DriverError } from './errors/errors'
import type { SSH_FIELD_AT_FAULT } from './ssh/params'

export interface ConnectionPatch {
  database?: string
  host?: string
  https?: boolean
  options?: string
  port?: string
  sshEnabled?: boolean
  type?: ConnectionType
}

export interface Diagnosis {
  fix?: { label: string; patch: ConnectionPatch }
  focus?: 'database' | 'password' | 'user' | (typeof SSH_FIELD_AT_FAULT)[string]
  hint: string
  offline?: true
  title: string
}

export interface DiagnosisContext {
  desktop: boolean
  error?: DriverError
  message: string
  online: boolean
  parts: ConnectionParts
}

export interface DiagnosisRule {
  codes?: { [D in Dialect]?: readonly DialectErrorCodes[D][] }
  match: RegExp
  diagnose: (context: DiagnosisContext) => Diagnosis
  engine?: ConnectionType
  providers?: Provider[]
  offline?: 'device' | 'host'
  tunnel?: true
}
