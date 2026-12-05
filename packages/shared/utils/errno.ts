import type { constants } from 'node:os'

export const hasErrnoCode = (
  error: unknown,
  code: keyof typeof constants.errno
) => error instanceof Error && 'code' in error && error.code === code
