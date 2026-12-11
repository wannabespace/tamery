import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { Hex64, Url, Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { RowFields } from '../schemas'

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
  urls: Schema.Array(Schema.String),
})

export const Attestation = {
  nonce: Hex64,
  origin: Url,
}

export const Challenge = { codeChallenge: Schema.String }

const SEALED_LENGTH = 4 * 1024 * 1024
const FRAMES_PER_PUSH = 256

export const LinkKey = Schema.String.check(Schema.isMaxLength(64))

const Sealed = Schema.String.check(Schema.isMaxLength(SEALED_LENGTH))

export const LinkRequest = Schema.Struct({
  ephemeralKey: LinkKey,
  relayId: Uuid7,
  sealed: Sealed,
})

export const LinkFrame = Schema.Struct({
  data: Sealed,
  end: Schema.Boolean,
  seq: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})

export const LinkCommand = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('request'), request: LinkRequest }),
  Schema.Struct({ kind: Schema.Literal('cancel'), relayId: Uuid7 }),
])

export const LinkPush = Schema.Struct({
  frames: Schema.Array(LinkFrame).check(Schema.isMaxLength(FRAMES_PER_PUSH)),
  refused: Schema.Boolean,
})
