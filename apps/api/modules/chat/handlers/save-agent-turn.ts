import type { AppUIMessage } from '@tamery/ai/message'
import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { FailedAgents } from '@tamery/api-contract/chat/stream-chat'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { agentReport } from '@tamery/shared/ai/agent-report'
import { NotFound } from '@tamery/shared/errors/http'
import { pick } from '@tamery/shared/utils'
import { validateUIMessages } from 'ai'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { requirePermission } from '~/rpc/permissions'

import { invalidMessages, busy, goneOn } from '../answer'
import { namedAgents } from '../failed-agents'
import { ChatPersist } from '../persist'
import { chatsChannel } from '../publishers'
import { ChatSession } from '../session'
import { storeTitle } from '../turn-extras'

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
      agent: Schema.optional(agentReport),
      failedProviders: Schema.optional(FailedAgents),
      finishedAt: Schema.optional(Schema.Number),
      startedAt: Schema.optional(Schema.Number),
    })
  )
)

const holdsOnly = (message: AppUIMessage, types: ReadonlySet<PartType>) =>
  message.parts.every((part) => types.has(part.type))

// WARN(security): Stores the agent's work unpaid, bar an `aiTitle`: parts no Tamery tool or judge reads, timing, its report, failed agents by id; the server writes the rest.
export const saveAgentTurnHandler = ChatRpcs.toLayerHandler(
  'SaveAgentTurn',
  Effect.gen(function* makeSaveAgentTurn() {
    const aiProviders = yield* AiProviders
    const background = yield* BackgroundWork
    const chatEvents = yield* chatsChannel
    const chatSession = yield* ChatSession
    const chatStream = yield* ChatStream
    const db = yield* Db
    const persist = yield* ChatPersist
    return (input) =>
      Effect.gen(function* saveAgentTurn() {
        const { user } = yield* CurrentSession
        const access = yield* AiAccess
        yield* requirePermission('ai.chat.use')
        const agent = access.aiProviders
          ?.flatMap((row) => (row.kind === 'agent' ? [row] : []))
          .find(({ id }) => id === input.providerId)
        if (!agent) {
          return yield* new NotFound({
            message: 'This agent is no longer in Settings → AI.',
          })
        }
        const [asked, answer] = (yield* Effect.tryPromise(() =>
          validateUIMessages<AppUIMessage>({
            messages: input.messages,
            metadataSchema: agentMetadata,
          })
        ).pipe(Effect.catch(() => Effect.fail(invalidMessages())))).map(
          ({ metadata, ...message }) => ({
            ...message,
            metadata: {
              ...pick(metadata ?? {}, ['agent', 'finishedAt', 'startedAt']),
              ...(metadata?.failedProviders && {
                failedProviders: namedAgents(
                  access.aiProviders,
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
          return yield* invalidMessages()
        }
        const owner = { chatId: input.chatId, userId: user.id }
        const chat = yield* chatSession.ensureChat({
          ...owner,
          connectionResourceId: input.connectionResourceId,
        })
        const turn = yield* chatStream.begin(input.chatId)
        if (!turn) {
          return yield* busy()
        }
        const publish = yield* Effect.gen(function* storeTurn() {
          if (
            input.resumeOf &&
            !(yield* persist.isPausedAt({
              chatId: input.chatId,
              resumeOf: input.resumeOf,
            }))
          ) {
            return yield* goneOn()
          }
          return yield* db.transaction(() =>
            Effect.all([
              persist.truncateFrom({ ...owner, messageId: asked.id }),
              persist.persistMessage({ ...owner, message: asked }),
              ...(answer
                ? [persist.persistMessage({ ...owner, message: answer })]
                : []),
            ])
          )
        }).pipe(Effect.ensuring(turn.release))
        yield* Effect.all(publish, { discard: true })
        if (!chat.title && answer) {
          yield* background.fork(
            storeTitle(
              { chatEvents, db },
              {
                ...owner,
                messages: [asked],
                payer: input.aiTitle
                  ? aiProviders.payFor({ ...access, user })
                  : Effect.succeed(null),
              }
            )
          )
        }
        if (answer) {
          const since = new Date(
            Math.min(answer.metadata?.startedAt ?? Date.now(), Date.now())
          )
          yield* Effect.all(
            [
              aiProviders.recordStatus(user.id, agent.id, null, since),
              ...(answer.metadata?.failedProviders ?? []).map(
                ({ id, status }) =>
                  aiProviders.recordStatus(user.id, id, status, since)
              ),
            ],
            { discard: true }
          )
        }
      }).pipe(Db.orDie)
  })
)
