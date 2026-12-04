import { chats, schemaNotes } from '@tamery/db/schema'
import { ChatNotFound } from '@tamery/shared/errors/chat'
import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { and, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { SafeEntries } from '~/modules/safe-storage'
import { inMemberWorkspace } from '~/modules/workspaces'
import { Db } from '~/platform/db'

import { chatsChannel } from './publishers'

const make = Effect.gen(function* makeChatSession() {
  const db = yield* Db
  const chatEvents = yield* chatsChannel
  const safeEntries = yield* SafeEntries

  const connection = Effect.fn(function* connection(data: {
    connectionResourceId: string
    userId: string
  }) {
    const resource = yield* db.query.connectionsResources.findFirst({
      columns: { name: true },
      where: {
        connection: { RAW: inMemberWorkspace(data.userId) },
        id: { eq: data.connectionResourceId },
      },
      with: {
        connection: { columns: { id: true, name: true, type: true } },
      },
    })
    if (!resource?.connection) {
      return yield* Effect.fail(new ConnectionResourceNotFound())
    }
    const notes = yield* db
      .select({
        column: schemaNotes.column,
        note: schemaNotes.note,
        schema: schemaNotes.schema,
        table: schemaNotes.table,
      })
      .from(schemaNotes)
      .where(
        and(
          eq(schemaNotes.connectionResourceId, data.connectionResourceId),
          eq(schemaNotes.userId, data.userId)
        )
      )
    const saved = yield* safeEntries.list(data.userId)
    return {
      ...resource.connection,
      notes,
      resource: resource.name,
      safeEntries: saved.map(({ name }) => name),
    }
  })

  return {
    connection,
    // WARN(security): Every chat procedure finds its chat here, so a member who left the workspace reaches none of its chats.
    owned: (chatId: string, userId: string) =>
      db.query.chats
        .findFirst({
          columns: { connectionResourceId: true, parentChatId: true },
          where: {
            connectionResource: {
              connection: { RAW: inMemberWorkspace(userId) },
            },
            id: { eq: chatId },
            userId: { eq: userId },
          },
        })
        .pipe(Effect.map((chat) => chat ?? null)),
    ensureChat: Effect.fn(function* ensureChat(data: {
      chatId: string
      connectionResourceId: string
      subagent?: { parentChatId: string; title: string }
      userId: string
    }) {
      const chatConnection = yield* connection(data)

      const findOwnedChat = db.query.chats.findFirst({
        columns: {
          compactAt: true,
          parentChatId: true,
          title: true,
        },
        where: {
          connectionResourceId: { eq: data.connectionResourceId },
          id: { eq: data.chatId },
          userId: { eq: data.userId },
        },
      })
      const existing = yield* findOwnedChat

      if (!existing && data.subagent) {
        const { parentChatId } = data.subagent
        const parent = yield* db.query.chats.findFirst({
          columns: { connectionResourceId: true, parentChatId: true },
          where: { id: { eq: parentChatId }, userId: { eq: data.userId } },
        })
        if (
          !parent ||
          parent.parentChatId ||
          parent.connectionResourceId !== data.connectionResourceId
        ) {
          return yield* Effect.fail(new ChatNotFound())
        }
      }

      const [inserted] = existing
        ? []
        : yield* db
            .insert(chats)
            .values({
              connectionResourceId: data.connectionResourceId,
              id: data.chatId,
              parentChatId: data.subagent?.parentChatId,
              title: data.subagent?.title,
              userId: data.userId,
            })
            .onConflictDoNothing()
            .returning()
      const chat = existing ?? inserted ?? (yield* findOwnedChat)
      if (!chat) {
        return yield* Effect.fail(new ChatNotFound())
      }

      if (inserted) {
        yield* chatEvents.publish(data.userId, {
          type: 'insert',
          value: inserted,
        })
      }
      return {
        compactAt: chat.compactAt,
        connection: chatConnection,
        isSubagent: !!chat.parentChatId,
        title: chat.title,
      }
    }),
  }
})

export class ChatSession extends Context.Service<
  ChatSession,
  Effect.Success<typeof make>
>()('chat/ChatSession') {
  static readonly layer = Layer.effect(this, make)
}
