import { ChatStream } from '@tamery/ai/features'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import {
  chatEffort,
  chatModelPick,
  MODEL_UNAVAILABLE_MESSAGE,
} from '@tamery/ai/models'
import { parseAttachmentRef } from '@tamery/shared/attachments'
import { validateUIMessages } from 'ai'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { mapTaggedErrors } from '~/orpc/errors'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { BackgroundWork } from '~/platform/background'
import { runtime } from '~/runtime'

import { Attachments } from '../../attachments'
import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'
import { ChatTurn } from '../../turn'

const MAX_AGENTS = 100

const isAttachmentId = Schema.is(Schema.String.check(Schema.isUUID(7)))

// WARN: Never a remote URL: the model provider would fetch it on the user's behalf.
const attachmentsFit = Effect.fn(function* attachmentsFit(
  chatId: string,
  message: AppUIMessage
) {
  const files = message.parts.filter((part) => part.type === 'file')
  if (files.length > CHAT_LIMITS.attachments) {
    return false
  }
  const attachments = yield* Attachments
  const fits = yield* Effect.all(
    files.map((file) => {
      if (!CHAT_LIMITS.attachmentTypes.has(file.mediaType)) {
        return Effect.succeed(false)
      }
      const ref = parseAttachmentRef(file.url)
      if (ref) {
        return ref.chatId === chatId && isAttachmentId(ref.id)
          ? attachments.exists(ref)
          : Effect.succeed(false)
      }
      const prefix = `data:${file.mediaType};base64,`
      return Effect.succeed(
        file.url.startsWith(prefix) &&
          ((file.url.length - prefix.length) * 3) / 4 <=
            CHAT_LIMITS.attachmentBytes
      )
    }),
    { concurrency: 'unbounded' }
  )
  return fits.every(Boolean)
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
      fellBackFrom: Schema.optionalKey(
        Schema.Array(Schema.String.check(Schema.isUUID(7))).check(
          Schema.isMaxLength(MAX_AGENTS)
        )
      ),
      model: Schema.optionalKey(chatModelPick),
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
    MODEL_UNAVAILABLE: { message: MODEL_UNAVAILABLE_MESSAGE },
  })
  .use(paidAiMiddleware)
  .handler(async function* streamHandler(options) {
    const { context, errors, input } = options
    const started = await runtime.runPromise(
      mapTaggedErrors(
        Effect.gen(function* startTurn() {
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
          if (!(yield* attachmentsFit(input.chatId, turn))) {
            return yield* Effect.fail(errors.BAD_REQUEST())
          }

          const background = yield* BackgroundWork
          const persist = yield* ChatPersist
          const attachments = yield* Attachments
          const chatTurn = yield* ChatTurn
          const owner = { chatId: input.chatId, userId: context.user.id }
          const failed =
            context.aiProviders?.filter(
              ({ id, kind }) =>
                kind === 'agent' && !!input.fellBackFrom?.includes(id)
            ) ?? []
          const aiProviders = yield* AiProviders
          const since = new Date()
          for (const agent of failed) {
            yield* background.fork(
              aiProviders.recordStatus(
                context.user.id,
                agent.id,
                'unavailable',
                since
              )
            )
          }
          const turnStream = yield* chatTurn.start({
            ...owner,
            fellBackFrom: failed.map(({ name }) => name ?? ''),
            chat: {
              ...chat,
              compactAt: chat.compactAt ?? context.user.chatCompactAt ?? null,
            },
            payer: context.payer,
            persistTurn: Effect.gen(function* persistTurn() {
              if (turn.role !== 'user') {
                yield* persist.persistToolOutputs({ ...owner, message: turn })
                return
              }
              yield* persist.truncateFrom({ ...owner, messageId: turn.id })
              const stored = yield* attachments.store(input.chatId, turn)
              yield* persist.persistMessage({
                ...owner,
                message: stored.message,
              })
              yield* background.fork(stored.copy)
            }),
            settings: input,
          })
          // WARN: Another chat's message to a chat that is answering is refused, never joined: its sender would read someone else's answer as the reply.
          if (!turnStream && turn.role === 'user' && isRelayed(turn)) {
            return yield* Effect.fail(errors.CONFLICT())
          }
          return turnStream
        }),
        { ...options, kind: 'handler' }
      )
    )

    if (started) {
      yield* started
      return
    }

    const active = await runtime.runPromise(
      Effect.andThen(ChatStream, (chatStream) =>
        chatStream.resume(input.chatId)
      )
    )
    if (!active) {
      throw errors.CONFLICT()
    }

    yield* active
  })
