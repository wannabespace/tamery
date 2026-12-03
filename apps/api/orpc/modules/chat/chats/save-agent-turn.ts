import { ChatStream } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import { pick } from '@tamery/shared/utils'
import { validateUIMessages } from 'ai'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { FailedAgents, namedAgents } from '~/modules/chat/failed-agents'
import { ChatPersist } from '~/modules/chat/persist'
import { ChatSession } from '~/modules/chat/session'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

type PartType = AppUIMessage['parts'][number]['type']

const ASKED_PARTS = new Set<PartType>(['text'])
const ANSWER_PARTS = new Set<PartType>([
  'dynamic-tool',
  'reasoning',
  'step-start',
  'text',
])

const agentMetadata = Schema.toStandardSchemaV1(
  Schema.UndefinedOr(
    Schema.Struct({
      failedProviders: Schema.optional(FailedAgents),
      finishedAt: Schema.optional(Schema.Number),
      startedAt: Schema.optional(Schema.Number),
    })
  )
)

const holdsOnly = (message: AppUIMessage, types: ReadonlySet<PartType>) =>
  message.parts.every((part) => types.has(part.type))

/** WARN(security): Stores the user's own agent's work unpaid: only parts no Tamery tool or judge reads, timing and failed agents by id; the server writes the rest. */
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
    CONFLICT: { message: 'This chat is already generating an answer.' },
    NOT_FOUND: { message: 'This agent is no longer in Settings → AI.' },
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
      ({ metadata, ...message }) => ({
        ...message,
        metadata: {
          ...pick(metadata ?? {}, ['finishedAt', 'startedAt']),
          ...(metadata?.failedProviders && {
            failedProviders: namedAgents(
              context.aiProviders,
              metadata.failedProviders
            ),
          }),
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
    const chatStream = yield* ChatStream
    const turn = yield* chatStream.begin(input.chatId)
    if (!turn) {
      return yield* Effect.fail(errors.CONFLICT())
    }
    const publish = yield* db
      .transaction(() =>
        Effect.all([
          persist.truncateFrom({ ...owner, messageId: asked.id }),
          persist.persistMessage({ ...owner, message: asked }),
          ...(answer
            ? [persist.persistMessage({ ...owner, message: answer })]
            : []),
        ])
      )
      .pipe(Effect.ensuring(turn.release))
    yield* Effect.all(publish, { discard: true })
    if (answer) {
      const aiProviders = yield* AiProviders
      const since = new Date(
        Math.min(answer.metadata?.startedAt ?? Date.now(), Date.now())
      )
      yield* Effect.all(
        [
          aiProviders.recordStatus(context.user.id, agent.id, null, since),
          ...(answer.metadata?.failedProviders ?? []).map(({ id, status }) =>
            aiProviders.recordStatus(context.user.id, id, status, since)
          ),
        ],
        { discard: true }
      )
    }
  })
