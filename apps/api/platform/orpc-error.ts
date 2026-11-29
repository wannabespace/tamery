import type { ORPCErrorCode } from '@orpc/server'

export interface ORPCErrorShape {
  readonly code: ORPCErrorCode
  readonly message: string
}

export type ORPCErrorTable = Record<string, (error: never) => ORPCErrorShape>
