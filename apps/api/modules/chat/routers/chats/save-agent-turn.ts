import type { AppUIMessage } from '@tamery/ai/message'
import { pick } from '@tamery/shared/utils'
import { validateUIMessages } from 'ai'
import { Effect, Schema } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'

const chatAgent = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
})

type PartType = AppUIMessage['parts'][number]['type']

const ASKED_PARTS = new Set<PartType>(['text'])
const ANSWER_PARTS = new Set<PartType>([
  'dynamic-tool',
  'reasoning',
  'step-start',
  'text',
])

const agentMetadata = Schema.toStandardSchemaV1(
  Schema.Struct({
    finishedAt: Schema.optional(Schema.Number),
    startedAt: Schema.optional(Schema.Number),
  })
)

const holdsOnly = (message: AppUIMessage, types: ReadonlySet<PartType>) =>
  message.parts.every((part) => types.has(part.type))

/** WARN: Stores what the user's own agent did, so it never reaches `paidAiMiddleware`, and holds only parts no Tamery tool or approval judge reads, and only the timing metadata: the rest is server-written and drives the context meter, model label and suggestions. */
export const saveAgentTurn = orpc
  .use(aiPermissionsMiddleware)
  .input(
    Schema.Struct({
      agent: chatAgent,
      chatId: Schema.String.check(Schema.isUUID(7)),
      connectionResourceId: Schema.String.check(Schema.isUUID(7)),
      messages: Schema.Array(Schema.Unknown).check(
        Schema.isMinLength(1),
        Schema.isMaxLength(2)
      ),
    })
  )
  .errors({
    BAD_REQUEST: { message: 'Invalid messages' },
  })
  .effect(function* saveAgentTurnHandler({ context, errors, input }) {
    yield* requirePermission('ai.chat.use')
    const [asked, answer] = (yield* Effect.tryPromise(() =>
      validateUIMessages<AppUIMessage>({
        messages: input.messages,
        metadataSchema: agentMetadata,
      })
    ).pipe(Effect.catch(() => Effect.fail(errors.BAD_REQUEST())))).map(
      (message) => ({
        ...message,
        metadata: pick(message.metadata ?? {}, ['finishedAt', 'startedAt']),
      })
    )
    if (
      asked?.role !== 'user' ||
      !holdsOnly(asked, ASKED_PARTS) ||
      (answer &&
        (answer.role !== 'assistant' ||
          answer.parts.length === 0 ||
          !holdsOnly(answer, ANSWER_PARTS)))
    ) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }
    const owner = { chatId: input.chatId, userId: context.user.id }
    const chatSession = yield* ChatSession
    yield* chatSession.ensureChat({
      ...owner,
      agent: input.agent,
      connectionResourceId: input.connectionResourceId,
    })
    const persist = yield* ChatPersist
    const db = yield* Db
    yield* db.transaction(() =>
      Effect.gen(function* saveTurn() {
        yield* persist.truncateFrom({ ...owner, messageId: asked.id })
        yield* persist.persistMessage({ ...owner, message: asked })
        if (answer) {
          yield* persist.persistMessage({ ...owner, message: answer })
        }
      })
    )
  })
