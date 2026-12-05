import { parseJson } from '@tamery/shared/format/value-text'
import { Context } from 'effect'
import type { TypeCast } from 'mysql2'

import { jsonCast, typeCast } from './client'

const INTEGER_TEXT = /^-?\d+$/u

/** WARN(deprecated): 0.x clients got mysql2's JSON: a bigint only from plain digits, so a DECIMAL or double past 2^53 rounds. */
export const deprecatedRoundingJsonCast = jsonCast((text) =>
  parseJson(text, (source) => (INTEGER_TEXT.test(source) ? source : null))
)

export const MysqlJsonCast = Context.Reference<TypeCast>(
  'connection/MysqlJsonCast',
  { defaultValue: () => typeCast }
)
