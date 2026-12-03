import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { Schema } from 'effect'
import { z } from 'zod'

import { RowFields, Url } from '../../../rpc/schemas'

const Row = { ...RowFields, userId: Schema.String }

export const ConnectionMachine = Schema.Struct({
  ...Row,
  connectionId: Schema.String,
  machineId: Schema.Union([
    Schema.Literal(TAMERY_CLOUD),
    Schema.String.pipe(
      Schema.refine(
        (id): id is MachineId => machineIdSchema.safeParse(id).success
      )
    ),
  ]),
})

export const Machine = Schema.Struct({
  ...Row,
  name: Schema.String,
  seenAt: Schema.Date,
  urls: Schema.mutable(Schema.Array(Schema.String)),
})

export const Attestation = {
  nonce: Schema.String.check(
    Schema.isPattern(z.regexes.hex),
    Schema.isMinLength(64),
    Schema.isMaxLength(64)
  ),
  origin: Url,
}

export const Challenge = { codeChallenge: Schema.String }
