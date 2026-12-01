import type { AppUIMessage } from '@tamery/ai/message'
import { pick } from '@tamery/shared/utils'
import { validateUIMessages } from 'ai'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'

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
      chatId: Schema.String.check(Schema.isUUID(7)),
      connectionResourceId: Schema.String.check(Schema.isUUID(7)),
      messages: Schema.Array(Schema.Unknown).check(
        Schema.isMinLength(1),
        Schema.isMaxLength(2)
      ),
      providerId: Schema.String.check(Schema.isUUID(7)),
    })
  )
  .errors({
    BAD_REQUEST: { message: 'Invalid messages' },
    NOT_FOUND: { message: 'This agent is no longer in Settings → Providers.' },
  })
  .effect(function* saveAgentTurnHandler({ context, errors, input }) {
    yield* requirePermission('ai.chat.use')
    const agent = context.aiProviders
      ?.flatMap((row) => (row.kind === 'agent' ? [row] : []))
      .find(({ id }) => id === input.providerId)
    if (!agent) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
    const [asked, answer] = (yield* Effect.tryPromise(() =>
      validateUIMessages<AppUIMessage>({
        messages: input.messages,
        metadataSchema: agentMetadata,
      })
    ).pipe(Effect.catch(() => Effect.fail(errors.BAD_REQUEST())))).map(
      (message) => ({
        ...message,
        metadata: {
          ...pick(message.metadata ?? {}, ['finishedAt', 'startedAt']),
          provider: {
            id: agent.id,
            kind: 'agent' as const,
            name: agent.name,
          },
        },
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
    if (answer) {
      const aiProviders = yield* AiProviders
      yield* aiProviders.recordStatus(
        context.user.id,
        agent.id,
        null,
        new Date(answer.metadata?.startedAt ?? Date.now())
      )
    }
  })
