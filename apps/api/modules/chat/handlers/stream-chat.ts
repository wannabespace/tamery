import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { parseAttachmentRef } from '@tamery/shared/ai/attachments'
import { NotFound } from '@tamery/shared/errors/http'
import { Uuid7 } from '@tamery/shared/schemas'
import { omit } from '@tamery/shared/utils'
import { validateUIMessages } from 'ai'
import { Effect, Schema, Stream } from 'effect'

import { AiProviders, Credits } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'

import { AgentRelay } from '../agent-relay'
import {
  invalidMessages,
  busy,
  getUnpaidError,
  fromAnswer,
  goneOn,
} from '../answer'
import { Attachments } from '../attachments'
import { namedAgents } from '../failed-agents'
import { ChatPersist } from '../persist'
import { ChatSession } from '../session'
import { ChatTurn } from '../turn'

const isAttachmentId = Schema.is(Uuid7)

const ATTACHMENT_ERRORS = {
  BAD_REQUEST: invalidMessages,
  NOT_FOUND: () =>
    new NotFound({
      message:
        'An attached file is no longer available. Remove it and send again.',
    }),
}

export const streamChatHandler = ChatRpcs.toLayerHandler(
  'StreamChat',
  Effect.gen(function* makeStreamChat() {
    const agentRelay = yield* AgentRelay
    const aiProviders = yield* AiProviders
    const attachments = yield* Attachments
    const background = yield* BackgroundWork
    const chatSession = yield* ChatSession
    const chatStream = yield* ChatStream
    const chatTurn = yield* ChatTurn
    const credits = yield* Credits
    const db = yield* Db
    const persist = yield* ChatPersist
    // WARN(security): Never a remote URL: the model provider would fetch it on the user's behalf.
    const getAttachmentsError = Effect.fn(function* getAttachmentsError(
      chatId: string,
      message: AppUIMessage
    ) {
      const files = message.parts.filter((part) => part.type === 'file')
      if (files.length > CHAT_LIMITS.attachments) {
        return 'BAD_REQUEST'
      }
      const errors = yield* Effect.all(
        files.map((file) => {
          const ref = parseAttachmentRef(file.url)
          const prefix = `data:${file.mediaType};base64,`
          if (
            !CHAT_LIMITS.attachmentTypes.has(file.mediaType) ||
            (ref
              ? ref.chatId !== chatId || !isAttachmentId(ref.id)
              : !file.url.startsWith(prefix) ||
                ((file.url.length - prefix.length) * 3) / 4 >
                  CHAT_LIMITS.attachmentBytes)
          ) {
            return Effect.succeed('BAD_REQUEST' as const)
          }
          return ref
            ? attachments
                .exists(ref)
                .pipe(
                  Effect.map((exists) =>
                    exists ? null : ('NOT_FOUND' as const)
                  )
                )
            : Effect.succeed(null)
        }),
        { concurrency: 'unbounded' }
      )
      return (
        errors.find((error) => error === 'BAD_REQUEST') ??
        errors.find(Boolean) ??
        null
      )
    })
    return (input) =>
      Stream.unwrap(
        Effect.gen(function* streamChat() {
          const { user } = yield* CurrentSession
          const access = yield* AiAccess
          const messages = yield* Effect.tryPromise(() =>
            validateUIMessages<AppUIMessage>({ messages: input.messages })
          ).pipe(Effect.catch(() => Effect.fail(invalidMessages())))
          const turn = messages.at(-1)
          if (!turn || turn.role === 'system') {
            return yield* invalidMessages()
          }
          const chat = yield* chatSession.ensureChat({
            chatId: input.chatId,
            connectionResourceId: input.connectionResourceId,
            subagent: input.subagent,
            userId: user.id,
          })
          const attachmentsError = yield* getAttachmentsError(
            input.chatId,
            turn
          )
          if (attachmentsError) {
            return yield* ATTACHMENT_ERRORS[attachmentsError]()
          }
          const owner = { chatId: input.chatId, userId: user.id }
          const persistTurn = Effect.gen(function* persistTurn() {
            if (
              input.resumeOf &&
              !(yield* persist.isPausedAt({
                chatId: input.chatId,
                resumeOf: input.resumeOf,
              }))
            ) {
              return yield* goneOn()
            }
            if (turn.role !== 'user') {
              const accepted = yield* persist.persistToolOutputs({
                ...owner,
                message: turn,
              })
              return accepted ? undefined : yield* invalidMessages()
            }
            const stored = yield* attachments.store(input.chatId, turn)
            // WARN(race): Truncate and store commit together: a failure in between would delete the old turn on every device and store no new one.
            const publish = yield* db.transaction(() =>
              Effect.all([
                persist.truncateFrom({ ...owner, messageId: turn.id }),
                // WARN(security): A user turn's metadata is the server's: `stopped` and `provider` steer later turns, so the window's copy is dropped.
                persist.persistMessage({
                  ...owner,
                  message: omit(stored.message, ['metadata']),
                }),
              ])
            )
            yield* Effect.all(publish, { discard: true })
            yield* background.fork(stored.copy)
          })
          const failed = namedAgents(access.aiProviders, input.failedProviders)
          const since = new Date()
          for (const agent of failed) {
            yield* background.fork(
              aiProviders.recordStatus(user.id, agent.id, agent.status, since)
            )
          }
          const relayed = yield* agentRelay.answer({
            access,
            chat,
            chatId: input.chatId,
            failed,
            model: input.model,
            persistTurn,
            providerId: input.providerId,
            turn,
            user,
          })
          if (relayed.stream) {
            return relayed.stream
          }
          const payer = yield* aiProviders.payFor(
            { ...access, user },
            input.providerId
          )
          if (!payer) {
            return yield* getUnpaidError(
              access,
              input.providerId,
              relayed.failed
            )
          }
          if (!access.aiProviders) {
            yield* credits.paidSlot(user.id)
          }
          const startTurn = Effect.suspend(() =>
            chatTurn.start({
              ...owner,
              chat: {
                ...chat,
                compactPercent:
                  chat.compactPercent ?? user.chatCompactPercent ?? null,
              },
              failedProviders: relayed.failed,
              commandShell: input.commandShell,
              hasFolder: input.hasFolder,
              localTools: input.localTools,
              payer,
              persistTurn,
              settings: input,
            })
          )
          const started = yield* startTurn
          if (started) {
            return started
          }
          // WARN(race): Another chat's message to a chat that is answering is refused, never joined: its sender would read someone else's answer as the reply.
          if (turn.role === 'user' && isRelayed(turn)) {
            return yield* busy()
          }
          // WARN(race): A claim left by a dead instance is gone once `resume` finds no stream, so the turn gets one more try.
          return (
            (yield* chatStream.resume(input.chatId)) ??
            (yield* startTurn) ??
            (yield* busy())
          )
        }).pipe(Effect.map(fromAnswer))
      )
  })
)
