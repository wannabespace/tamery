import { ChatStream } from '@tamery/ai/features'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import { chatEffort } from '@tamery/ai/models'
import { parseAttachmentRef } from '@tamery/shared/attachments'
import { ModelUnavailable } from '@tamery/shared/errors/chat'
import { omit } from '@tamery/shared/utils'
import { validateUIMessages } from 'ai'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { runtime } from '~/runtime'

import { Attachments } from '../../attachments'
import { FailedAgents, namedAgents } from '../../failed-agents'
import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'
import { ChatTurn } from '../../turn'
import { localTools } from './local-tools'
import { getUnpaidError } from './unpaid-error'

const isAttachmentId = Schema.is(Schema.String.check(Schema.isUUID(7)))

// WARN(security): Never a remote URL: the model provider would fetch it on the user's behalf.
const getAttachmentsError = Effect.fn(function* getAttachmentsError(
  chatId: string,
  message: AppUIMessage
) {
  const files = message.parts.filter((part) => part.type === 'file')
  if (files.length > CHAT_LIMITS.attachments) {
    return 'BAD_REQUEST'
  }
  const attachments = yield* Attachments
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
              Effect.map((exists) => (exists ? null : ('NOT_FOUND' as const)))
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

export const stream = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      connectionResourceId: Schema.String.check(Schema.isUUID(7)),
      messages: Schema.Array(Schema.ObjectKeyword),
      effort: Schema.optionalKey(chatEffort),
      fast: Schema.optionalKey(Schema.Boolean),
      failedProviders: Schema.optionalKey(FailedAgents),
      localTools,
      model: Schema.optionalKey(Schema.String),
      providerId: Schema.optionalKey(Schema.String.check(Schema.isUUID(7))),
      subagent: Schema.optionalKey(
        Schema.Struct({
          parentChatId: Schema.String.check(Schema.isUUID(7)),
          title: Schema.String.check(
            Schema.isMaxLength(CHAT_LIMITS.subagentTitle)
          ),
        })
      ),
    })
  )
  .errors({
    BAD_REQUEST: { message: 'Invalid messages' },
    CONFLICT: { message: 'This chat is already generating an answer.' },
    NOT_FOUND: {
      message:
        'An attached file is no longer available. Remove it and send again.',
    },
    [ModelUnavailable.code]: ModelUnavailable,
  })
  .use(paidAiMiddleware)
  .handler(async function* streamHandler({ context, errors, input }) {
    const answer = await runtime.runPromise(
      Effect.gen(function* answerTurn() {
        const messages = yield* Effect.tryPromise(() =>
          validateUIMessages<AppUIMessage>({ messages: input.messages })
        ).pipe(Effect.catch(() => Effect.fail(errors.BAD_REQUEST())))

        const turn = messages.at(-1)
        if (!turn || turn.role === 'system') {
          return yield* Effect.fail(errors.BAD_REQUEST())
        }

        const chatSession = yield* ChatSession
        const chat = yield* chatSession.ensureChat({
          chatId: input.chatId,
          connectionResourceId: input.connectionResourceId,
          subagent: input.subagent,
          userId: context.user.id,
        })
        const attachmentsError = yield* getAttachmentsError(input.chatId, turn)
        if (attachmentsError) {
          return yield* Effect.fail(errors[attachmentsError]())
        }

        const background = yield* BackgroundWork
        const persist = yield* ChatPersist
        const attachments = yield* Attachments
        const chatTurn = yield* ChatTurn
        const chatStream = yield* ChatStream
        const db = yield* Db
        const owner = { chatId: input.chatId, userId: context.user.id }
        const failed = namedAgents(context.aiProviders, input.failedProviders)
        const aiProviders = yield* AiProviders
        const payer = input.providerId
          ? yield* aiProviders.payFor(context, input.providerId)
          : context.payer
        if (!payer) {
          return yield* Effect.fail(getUnpaidError(context, input.providerId))
        }
        const since = new Date()
        for (const agent of failed) {
          yield* background.fork(
            aiProviders.recordStatus(
              context.user.id,
              agent.id,
              agent.status,
              since
            )
          )
        }
        const startTurn = Effect.suspend(() =>
          chatTurn.start({
            ...owner,
            failedProviders: failed,
            localTools: input.localTools,
            chat: {
              ...chat,
              compactAt: chat.compactAt ?? context.user.chatCompactAt ?? null,
            },
            payer,
            persistTurn: Effect.gen(function* persistTurn() {
              if (turn.role !== 'user') {
                const accepted = yield* persist.persistToolOutputs({
                  ...owner,
                  message: turn,
                })
                return accepted
                  ? undefined
                  : yield* Effect.fail(errors.BAD_REQUEST())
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
            }),
            settings: input,
          })
        )
        const started = yield* startTurn
        if (started) {
          return started
        }
        // WARN(race): Another chat's message to a chat that is answering is refused, never joined: its sender would read someone else's answer as the reply.
        if (turn.role === 'user' && isRelayed(turn)) {
          return yield* Effect.fail(errors.CONFLICT())
        }
        // WARN(race): A claim left by a dead instance is gone once `resume` finds no stream, so the turn gets one more try.
        return (
          (yield* chatStream.resume(input.chatId)) ??
          (yield* startTurn) ??
          (yield* Effect.fail(errors.CONFLICT()))
        )
      })
    )

    yield* answer
  })
