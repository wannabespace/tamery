import { Schema } from 'effect'

import { Uuid7 } from '../schemas'
import { agentReport } from './agent-report'

const TEXT_LENGTH = 100_000
const HISTORY_LENGTH = 30_000
export const REMOTE_MESSAGE_LENGTH = 1000
const ID_LENGTH = 200

export const REMOTE_TEXT_TOO_LONG_ERROR = `An agent on another computer takes up to ${TEXT_LENGTH.toLocaleString('en-US')} characters at once. Shorten the message, then send it again.`

export const isRemoteTextTooLong = (text: string) => text.length > TEXT_LENGTH

const Id = Schema.String.check(Schema.isMaxLength(ID_LENGTH))

const Fields = Schema.Record(Schema.String, Schema.Unknown)

export const RemoteAgentPromptSchema = Schema.Struct({
  agentId: Id,
  chatId: Uuid7,
  fresh: Schema.Boolean,
  history: Schema.NullOr(
    Schema.String.check(Schema.isMaxLength(HISTORY_LENGTH))
  ),
  text: Schema.String.check(Schema.isMaxLength(TEXT_LENGTH)),
})

export type RemoteAgentPrompt = typeof RemoteAgentPromptSchema.Type

/** WARN(security): A failure reaches the other device worded by the computer running the agent, never as its stderr, which can hold tokens. */
export const RemoteAgentAnswerSchema = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('answered'), report: agentReport }),
  Schema.Struct({
    kind: Schema.Literal('failed'),
    message: Schema.String.check(Schema.isMaxLength(REMOTE_MESSAGE_LENGTH)),
  }),
  Schema.Struct({
    kind: Schema.Literal('limited'),
    resetsAt: Schema.NullOr(Schema.Finite),
  }),
])

export type RemoteAgentAnswer = typeof RemoteAgentAnswerSchema.Type

const RemoteAgentEvent = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('update'), update: Fields }),
  Schema.Struct({
    id: Id,
    kind: Schema.Literal('permission'),
    toolCall: Fields,
  }),
  Schema.Struct({
    approved: Schema.Boolean,
    id: Id,
    kind: Schema.Literal('decision'),
    toolCallId: Id,
  }),
])

export const RemoteAgentItemSchema = Schema.Union([
  Schema.Struct({ event: RemoteAgentEvent, kind: Schema.Literal('event') }),
  Schema.Struct({
    answer: RemoteAgentAnswerSchema,
    kind: Schema.Literal('answer'),
  }),
])

export type RemoteAgentItem = typeof RemoteAgentItemSchema.Type
