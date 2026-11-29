import { objectEntries } from '@tamery/shared/utils'

import type {
  CONSTRAINT_KINDS,
  DriverError,
  DriverErrorCategory,
} from './errors'

export const getCategoryTable = <Code extends string>(
  tags: Partial<
    Record<Exclude<DriverError['_tag'], 'ConstraintViolation'>, readonly Code[]>
  >,
  constraints: Partial<
    Record<(typeof CONSTRAINT_KINDS)[number], readonly Code[]>
  > = {}
) =>
  new Map<string, DriverErrorCategory>([
    ...objectEntries(tags).flatMap(([tag, codes = []]) =>
      codes.map((code): [string, DriverErrorCategory] => [code, { tag }])
    ),
    ...objectEntries(constraints).flatMap(([kind, codes = []]) =>
      codes.map((code): [string, DriverErrorCategory] => [
        code,
        { kind, tag: 'ConstraintViolation' },
      ])
    ),
  ])
