import { MachineRefusal } from '@tamery/shared/errors/machine'
import type { MachineId } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { LinkFrame, LinkRequest } from '@tamery/shared/machine-link'
import { Hex64, Url, Uuid7 } from '@tamery/shared/schemas'
import { Schema, SchemaTransformation } from 'effect'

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

const isMachineRefusal = Schema.is(MachineRefusal)

const LaterRequest = Schema.Struct({ relayId: Uuid7 }).pipe(
  Schema.decodeTo(
    Schema.Struct({ kind: Schema.Literal('later'), relayId: Uuid7 }),
    SchemaTransformation.transform({
      decode: ({ relayId }) => ({ kind: 'later' as const, relayId }),
      encode: ({ relayId }) => ({ relayId }),
    })
  )
)

const LaterCommand = Schema.Struct({ kind: Schema.String }).pipe(
  Schema.decodeTo(
    Schema.Struct({ kind: Schema.Literal('later') }),
    SchemaTransformation.transform({
      decode: () => ({ kind: 'later' as const }),
      encode: (command: { readonly kind: string }) => command,
    })
  )
)

/** WARN(contract): A later API's request or command decodes as `later`, so this CLI refuses or skips it instead of dropping its link over it. */
export const LinkCommand = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('linked'), linkId: Uuid7 }),
  Schema.Struct({
    kind: Schema.Literal('request'),
    request: Schema.Union([LinkRequest, LaterRequest]),
  }),
  Schema.Struct({ kind: Schema.Literal('cancel'), relayId: Uuid7 }),
  LaterCommand,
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
  /** WARN(contract): A later CLI's reason decodes as `broken`, so its push still ends the exchange. */
  refused: Schema.NullOr(
    Schema.String.pipe(
      Schema.decodeTo(
        MachineRefusal,
        SchemaTransformation.transform({
          decode: (reason) => (isMachineRefusal(reason) ? reason : 'broken'),
          encode: (reason) => reason,
        })
      )
    )
  ),
})
