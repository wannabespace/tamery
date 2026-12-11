import { MachineRefusal } from '@tamery/shared/errors/machine'
import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { LinkFrame, LinkRequest } from '@tamery/shared/machine-link'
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

const PUSH_LENGTH = 1024 * 1024
const FRAMES_PER_PUSH = 64

export const LinkCommand = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('linked'), linkId: Uuid7 }),
  Schema.Struct({ kind: Schema.Literal('request'), request: LinkRequest }),
  Schema.Struct({ kind: Schema.Literal('cancel'), relayId: Uuid7 }),
])

export const LinkPush = Schema.Struct({
  frames: Schema.Array(LinkFrame).check(
    Schema.isMaxLength(FRAMES_PER_PUSH),
    Schema.makeFilter(
      (frames: readonly { data: string }[]) =>
        frames.reduce((length, { data }) => length + data.length, 0) <=
        PUSH_LENGTH,
      { message: `Expected at most ${PUSH_LENGTH} sealed characters per push` }
    )
  ),
  refused: Schema.NullOr(MachineRefusal),
})
