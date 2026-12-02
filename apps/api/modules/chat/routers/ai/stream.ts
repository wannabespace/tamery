import { ChatStream } from '@tamery/ai/features'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import { chatEffort } from '@tamery/ai/models'
import { MAX_AI_PROVIDERS } from '@tamery/shared/ai-provider'
import { parseAttachmentRef } from '@tamery/shared/attachments'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import { ModelUnavailable } from '@tamery/shared/errors/chat'
import { validateUIMessages } from 'ai'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { BackgroundWork } from '~/platform/background'
import { runtime } from '~/runtime'

import { Attachments } from '../../attachments'
import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'
import { ChatTurn } from '../../turn'
import { localTools } from './local-tools'

const isAttachmentId = Schema.is(Schema.String.check(Schema.isUUID(7)))

// WARN(security): Never a remote URL: the model provider would fetch it on the user's behalf.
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
      localTools,
      fellBackFrom: Schema.optionalKey(
        Schema.Array(Schema.String.check(Schema.isUUID(7))).check(
          Schema.isMaxLength(MAX_AI_PROVIDERS)
        )
      ),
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
    [ModelUnavailable.code]: ModelUnavailable,
  })
  .use(paidAiMiddleware)
  .handler(async function* streamHandler({ context, errors, input }) {
    const started = await runtime.runPromise(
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
          context.aiProviders?.flatMap((row) =>
            row.kind === 'agent' && input.fellBackFrom?.includes(row.id)
              ? [row]
              : []
          ) ?? []
        const aiProviders = yield* AiProviders
        // WARN(contract): A chat pinned to one provider never falls back to another; a pin on a provider that is off or gone is ignored, as in the window.
        const pinned = context.aiProviders?.find(
          ({ id }) => id === input.providerId
        )
        const payer = pinned
          ? yield* aiProviders.payFor({ ...context, aiProviders: [pinned] })
          : context.payer
        if (!payer && pinned?.kind === 'tamery') {
          return yield* Effect.fail(
            context.subscription ? new AiBudgetSpent() : new NoAiProvider()
          )
        }
        if (!payer) {
          return yield* Effect.fail(new ModelUnavailable())
        }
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
          fellBackFrom: failed.map(({ name }) => name),
          localTools: input.localTools,
          chat: {
            ...chat,
            compactAt: chat.compactAt ?? context.user.chatCompactAt ?? null,
          },
          payer,
          persistTurn: Effect.gen(function* persistTurn() {
            if (turn.role !== 'user') {
              yield* persist.persistToolOutputs({ ...owner, message: turn })
              return
            }
            yield* persist
              .truncateFrom({ ...owner, messageId: turn.id })
              .pipe(Effect.flatten)
            const stored = yield* attachments.store(input.chatId, turn)
            yield* persist
              .persistMessage({ ...owner, message: stored.message })
              .pipe(Effect.flatten)
            yield* background.fork(stored.copy)
          }),
          settings: input,
        })
        // WARN(race): Another chat's message to a chat that is answering is refused, never joined: its sender would read someone else's answer as the reply.
        if (!turnStream && turn.role === 'user' && isRelayed(turn)) {
          return yield* Effect.fail(errors.CONFLICT())
        }
        return turnStream
      })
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
